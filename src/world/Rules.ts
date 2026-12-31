/**
 * Sunlight damage is postponed. Flip this to true to restore health loss,
 * the burn overlay, and sun warnings. The day/night cycle stays on either way.
 */
export let SUNLIGHT_DAMAGE_ENABLED = false;

/** Test-only switch. The shipped game leaves sunlight damage off. */
export function setSunlightDamageEnabled(enabled: boolean): void {
  SUNLIGHT_DAMAGE_ENABLED = enabled;
}

/** New games begin at night, well before dawn. */
export const NEW_GAME_TIME = 0.02;
