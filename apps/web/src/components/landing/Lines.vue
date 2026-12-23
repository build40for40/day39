<script setup lang="ts">
const props = defineProps<{
  count: number;
  /** Which line is the moment worth posting. */
  lit: number;
  /** Whether that line is glowing yellow. Only one on the page should be. */
  on: boolean;
}>();

const lines = Array.from({ length: props.count }, (_, i) => {
  const near = Math.abs(Math.sin(i * 2.3 + 0.8));
  const lit = i === props.lit;
  return {
    lit,
    near: near > 0.8,
    left: ((i + 0.5 + (lit ? 0 : Math.sin(i * 4.1) * 0.26)) / props.count) * 100,
    top: lit ? 0 : 4 + 26 * Math.abs(Math.sin(i * 1.3)),
    bottom: lit ? "var(--lit-end, 0%)" : `${4 + 30 * Math.abs(Math.cos(i * 1.9))}%`,
    opacity: lit ? 1 : 0.24 + 0.66 * near * near,
  };
});
</script>

<template>
  <div class="lines" aria-hidden="true">
    <i
      v-for="(l, i) in lines"
      :key="i"
      :class="{ near: l.near, lit: l.lit, on: l.lit && on }"
      :style="{ left: `${l.left}%`, top: `${l.top}%`, bottom: l.bottom, opacity: l.opacity }"
    />
  </div>
</template>

<style scoped>
.lines {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

i {
  position: absolute;
  width: 1px;
  border-radius: 2px;
  background: var(--ice);
}

.near {
  box-shadow: 0 0 14px color-mix(in srgb, var(--ice) 45%, transparent);
  animation: brand-ice var(--glow-ice) ease-in-out infinite;
}

.lit {
  width: 2px;
  transition:
    background 0.6s,
    box-shadow 0.6s;
}

.on {
  background: var(--light);
  animation: brand-light var(--glow-light) ease-in-out infinite;
  box-shadow:
    0 0 10px color-mix(in srgb, var(--light) 70%, transparent),
    0 0 44px color-mix(in srgb, var(--light) 45%, transparent);
}
</style>
