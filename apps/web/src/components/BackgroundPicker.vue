<script setup lang="ts">
// What goes behind a highlight's card and audiogram: a palette colour, any other colour, or a photo.
import { colourOf, PALETTE, photoIdOf, type Highlight } from "@day39/core";
import { computed, ref } from "vue";
import { useEditor } from "../lib/editor.ts";

const props = defineProps<{ h: Highlight }>();
const editor = useEditor();

const NAMES = ["Red", "Blue", "Teal", "Purple", "Orange", "Slate"];
const hasPhoto = computed(() => photoIdOf(props.h) !== null);
const colour = computed(() => (hasPhoto.value ? null : colourOf(props.h).toLowerCase()));
const isCustom = computed(() => colour.value !== null && !PALETTE.some((c) => c.toLowerCase() === colour.value));
const file = ref<HTMLInputElement | null>(null);
const saving = ref(false);

const pick = (background: string) => editor.editHighlight(props.h, { background });

async function upload(e: Event) {
  const input = e.target as HTMLInputElement;
  const photo = input.files?.[0];
  // Cleared so choosing the same photo again still counts as a change.
  input.value = "";
  if (!photo) return;
  saving.value = true;
  await editor.setPhoto(props.h, photo);
  saving.value = false;
}
</script>

<template>
  <div class="picker" role="group" aria-label="Background of the card and audiogram">
    <span class="label small muted">Background</span>
    <button
      v-for="(c, i) in PALETTE"
      :key="c"
      class="dot"
      :class="{ on: colour === c.toLowerCase() }"
      :style="{ background: c }"
      :title="NAMES[i]"
      :aria-label="NAMES[i]"
      :aria-pressed="colour === c.toLowerCase()"
      @click="pick(c)"
    />
    <label class="custom small" :class="{ on: isCustom }">
      <input type="color" :value="colour ?? colourOf(h)" @change="pick(($event.target as HTMLInputElement).value)" />
      Any colour
    </label>
    <button class="small" :class="{ on: hasPhoto }" :aria-pressed="hasPhoto" :disabled="saving" @click="file?.click()">
      {{ saving ? "Uploading…" : hasPhoto ? "Change photo" : "Upload photo" }}
    </button>
    <input ref="file" type="file" accept="image/*" hidden @change="upload" />
  </div>
</template>

<style scoped>
.picker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.label {
  width: 74px;
  flex: none;
}

.dot {
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 50%;
}

.on,
.on:hover {
  outline: 2px solid var(--ice);
  outline-offset: 2px;
}

.custom {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius-button);
  cursor: pointer;
}

.custom input {
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  background: none;
  cursor: pointer;
}

@media (pointer: coarse) {
  .dot {
    width: var(--touch);
    height: var(--touch);
  }

  .custom,
  .picker > button:not(.dot) {
    min-height: var(--touch);
  }
}
</style>
