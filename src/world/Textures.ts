import * as THREE from "three";

function canvasTexture(draw: (ctx: CanvasRenderingContext2D, size: number) => void, size = 256): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not create a texture.");
  draw(ctx, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function noise(ctx: CanvasRenderingContext2D, size: number, alpha: number, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < size * 8; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.globalAlpha = alpha * Math.random();
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
}

function normalFrom(source: THREE.CanvasTexture): THREE.CanvasTexture {
  const image = source.image as HTMLCanvasElement;
  const size = image.width;
  const src = image.getContext("2d")!.getImageData(0, 0, size, size).data;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const out = ctx.createImageData(size, size);
  const heightAt = (x: number, y: number) => {
    const i = (((y + size) % size) * size + ((x + size) % size)) * 4;
    return (src[i]! + src[i + 1]! + src[i + 2]!) / 3;
  };
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = heightAt(x + 1, y) - heightAt(x - 1, y);
      const dy = heightAt(x, y + 1) - heightAt(x, y - 1);
      const i = (y * size + x) * 4;
      out.data[i] = 128 - dx;
      out.data[i + 1] = 128 - dy;
      out.data[i + 2] = 255;
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.repeat.copy(source.repeat);
  return texture;
}

export function grassTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#3d5a34";
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 0.35, "#2a4024");
    noise(ctx, size, 0.25, "#6a7d45");
  });
}

export function dirtTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#6a5340";
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 0.3, "#4a3828");
    noise(ctx, size, 0.2, "#8a7058");
  });
}

export function rockTexture(): THREE.CanvasTexture {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#6d6760";
    ctx.fillRect(0, 0, size, size);
    noise(ctx, size, 0.35, "#4a4642");
    noise(ctx, size, 0.2, "#8d8780");
  });
}

export function waterNormalTexture(): THREE.CanvasTexture {
  const texture = canvasTexture((ctx, size) => {
    ctx.fillStyle = "#8080ff";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 80; i += 1) {
      ctx.strokeStyle = `rgba(160,160,255,${0.15 + Math.random() * 0.2})`;
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 6 + Math.random() * 16, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, 256);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

let shared: {
  grass: THREE.CanvasTexture;
  dirt: THREE.CanvasTexture;
  rock: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
} | null = null;

export function worldTextures() {
  if (!shared) {
    shared = {
      grass: grassTexture(),
      dirt: dirtTexture(),
      rock: rockTexture(),
      water: waterNormalTexture(),
      grassNormal: grassTexture(),
    };
    shared.grassNormal = normalFrom(shared.grass);
    shared.grass.repeat.set(18, 18);
    shared.grassNormal.repeat.set(18, 18);
    shared.dirt.repeat.set(18, 18);
    shared.rock.repeat.set(14, 14);
  }
  return shared;
}
