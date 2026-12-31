import { clamp } from "./drive.js";

export function bindRoad(d, map) {
  // The chassis may be above another carriageway. Never apply a suspension
  // impulse from a deck several metres above or below its wheel.
  d.deck = (x, z, y) => {
    let best = null,
      delta = 1.55;
    for (const level of map.getRoadLevels(x, z)) {
      const diff = Math.abs(level - y);
      if (diff < delta) {
        best = level;
        delta = diff;
      }
    }
    return best;
  };
  d.floor = (x, z, y) => d.deck(x, z, y) ?? map.heightAt(x, z);
  d.sample = (x, z, y) => {
    const road = d.deck(x, z, y);
    const ground = road ?? map.heightAt(x, z);
    function slope(a, b) {
      const h = road == null ? map.heightAt(a, b) : d.deck(a, b, ground);
      return h == null ? 0 : clamp((h - ground) / 0.28, -0.24, 0.24);
    }
    return {
      y: ground,
      sx: slope(x + 0.28, z),
      sz: slope(x, z + 0.28),
      surface: road == null ? "grass" : "asphalt",
    };
  };
  d.ready = () => {
    const { x, z } = d.body.translation(),
      v = d.body.linvel();
    return (
      map.isCollisionReady(x, z) &&
      map.isCollisionReady(x + v.x * 0.85, z + v.z * 0.85)
    );
  };
}
