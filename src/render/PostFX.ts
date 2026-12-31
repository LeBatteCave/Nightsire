import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { QualitySettings } from "./Quality";

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    night: { value: 0 },
    grain: { value: 0 },
    time: { value: 0 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float night;
    uniform float grain;
    uniform float time;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      vec3 nightTint = color.rgb * vec3(0.82, 0.88, 1.08);
      float luma = dot(color.rgb, vec3(0.3, 0.5, 0.2));
      color.rgb = mix(vec3(luma), color.rgb, 0.86);
      color.rgb = pow(color.rgb, vec3(1.02));
      color.rgb = mix(color.rgb, nightTint, night * 0.42);
      color.rgb *= 1.0 - night * 0.12;
      float g = (hash(vUv * vec2(1920.0, 1080.0) + time) - 0.5) * grain;
      color.rgb += g;
      gl_FragColor = color;
    }
  `,
};

const SsaoShader = {
  uniforms: {
    tDiffuse: { value: null },
    tDepth: { value: null },
    cameraNear: { value: 0.1 },
    cameraFar: { value: 340 },
    resolution: { value: new THREE.Vector2(1, 1) },
    strength: { value: 0.55 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform float cameraNear;
    uniform float cameraFar;
    uniform vec2 resolution;
    uniform float strength;
    varying vec2 vUv;
    float readDepth(vec2 uv) {
      return texture2D(tDepth, uv).x;
    }
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float depth = readDepth(vUv);
      vec2 texel = 1.0 / resolution;
      float occl = 0.0;
      occl += step(depth + 0.002, readDepth(vUv + vec2(texel.x, 0.0)));
      occl += step(depth + 0.002, readDepth(vUv - vec2(texel.x, 0.0)));
      occl += step(depth + 0.002, readDepth(vUv + vec2(0.0, texel.y)));
      occl += step(depth + 0.002, readDepth(vUv - vec2(0.0, texel.y)));
      color.rgb *= 1.0 - (occl / 4.0) * strength;
      gl_FragColor = color;
    }
  `,
};

function setUniform(pass: ShaderPass, name: string, value: unknown): void {
  const uniform = pass.uniforms[name];
  if (uniform) uniform.value = value;
}

export class PostFX {
  private composer: EffectComposer | null = null;
  private grade: ShaderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private bokeh: BokehPass | null = null;
  private ssao: ShaderPass | null = null;
  private rays: ShaderPass | null = null;
  private depthTarget: THREE.WebGLRenderTarget | null = null;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.PerspectiveCamera,
  ) {}

  configure(quality: QualitySettings, width: number, height: number): void {
    this.dispose();
    const usePost = quality.bloom || quality.ssao || quality.dof || quality.grain;
    if (!usePost) return;

    this.depthTarget = new THREE.WebGLRenderTarget(width, height);
    this.depthTarget.depthTexture = new THREE.DepthTexture(width, height);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    if (quality.ssao) {
      this.ssao = new ShaderPass(SsaoShader);
      setUniform(this.ssao, "tDepth", this.depthTarget.depthTexture);
      setUniform(this.ssao, "cameraNear", this.camera.near);
      setUniform(this.ssao, "cameraFar", this.camera.far);
      const resolution = this.ssao.uniforms.resolution?.value as THREE.Vector2 | undefined;
      resolution?.set(width, height);
      this.composer.addPass(this.ssao);
    }
    if (quality.godRays) {
      this.rays = new ShaderPass({
        uniforms: {
          tDiffuse: { value: null },
          strength: { value: 0.35 },
        },
        vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
        fragmentShader: `
          uniform sampler2D tDiffuse;
          uniform float strength;
          varying vec2 vUv;
          void main() {
            vec2 dir = vec2(0.5, 0.82) - vUv;
            vec4 color = texture2D(tDiffuse, vUv);
            vec4 sum = color;
            for (int i = 1; i < 6; i++) {
              sum += texture2D(tDiffuse, vUv + dir * float(i) * 0.02);
            }
            gl_FragColor = mix(color, sum / 6.0, strength);
          }
        `,
      });
      this.composer.addPass(this.rays);
    }
    if (quality.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.35, 0.6, 0.82);
      this.composer.addPass(this.bloom);
    }
    if (quality.dof) {
      this.bokeh = new BokehPass(this.scene, this.camera, {
        focus: 4.2,
        aperture: 0.00018,
        maxblur: 0.008,
      });
      this.composer.addPass(this.bokeh);
    }
    this.grade = new ShaderPass(GradeShader);
    setUniform(this.grade, "grain", quality.grain ? 0.035 : 0);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.composer.setSize(width, height);
  }

  setNight(night: number): void {
    if (this.grade) setUniform(this.grade, "night", night);
  }

  setGodRays(amount: number): void {
    if (this.rays) setUniform(this.rays, "strength", amount);
  }

  setTime(time: number): void {
    if (this.grade) setUniform(this.grade, "time", time);
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (!this.composer) {
      this.renderer.render(scene, camera);
      return;
    }
    if (this.depthTarget && this.ssao) {
      this.renderer.setRenderTarget(this.depthTarget);
      this.renderer.render(scene, camera);
      this.renderer.setRenderTarget(null);
    }
    this.composer.render();
  }

  setSize(width: number, height: number): void {
    this.composer?.setSize(width, height);
    this.depthTarget?.setSize(width, height);
    if (this.ssao) {
      const resolution = this.ssao.uniforms.resolution?.value as THREE.Vector2 | undefined;
      resolution?.set(width, height);
    }
  }

  dispose(): void {
    this.composer?.dispose();
    this.depthTarget?.dispose();
    this.composer = null;
    this.grade = null;
    this.bloom = null;
    this.bokeh = null;
    this.ssao = null;
    this.depthTarget = null;
  }
}
