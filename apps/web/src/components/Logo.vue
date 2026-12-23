<script setup lang="ts">
const lines = [6, 15, 9, 19, 26, 12, 7];
const LIT = 4;
</script>

<template>
  <svg class="logo" viewBox="0 0 28 28" aria-hidden="true">
    <line v-for="(h, i) in lines" :key="i" :class="{ lit: i === LIT }" :x1="2 + i * 4" :x2="2 + i * 4" :y1="14 - h / 2" :y2="14 + h / 2" />
  </svg>
</template>

<style scoped>
.logo {
  width: 28px;
  height: 28px;
  flex: none;
}

line {
  stroke: #cdeaff;
  stroke-width: 1.5;
  stroke-linecap: round;
}

.lit {
  stroke: #ffdc5c;
  stroke-width: 2;
}
</style>
