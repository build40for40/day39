<script setup lang="ts">
// Five bars of a waveform, one of them bitten out in the accent colour.
</script>

<template>
  <svg class="logo" viewBox="0 0 28 28" aria-hidden="true">
    <rect x="2" y="10" width="3.2" height="8" rx="1.6" fill="currentColor" opacity=".45" />
    <rect x="7.6" y="6" width="3.2" height="16" rx="1.6" fill="currentColor" opacity=".7" />
    <rect x="13.2" y="2" width="3.2" height="24" rx="1.6" fill="var(--accent)" />
    <rect x="18.8" y="7" width="3.2" height="14" rx="1.6" fill="currentColor" opacity=".7" />
    <rect x="24.4" y="11" width="3.2" height="6" rx="1.6" fill="currentColor" opacity=".45" />
  </svg>
</template>

<style scoped>
.logo {
  width: 22px;
  height: 22px;
  flex: none;
}
</style>
