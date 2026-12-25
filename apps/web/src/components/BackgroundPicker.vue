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
    <label class="dot any" :class="{ on: isCustom }" title="Any colour">
      <input type="color" aria-label="Any colour" :value="colour ?? colourOf(h)" @change="pick(($event.target as HTMLInputElement).value)" />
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
  position: relative;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 50%;
}

.on,
.on:hover {
  outline: 2px solid var(--ice);
  outline-offset: 2px;
}

.any {
  background: conic-gradient(#f33, #fc3, #3c6, #3cf, #63f, #f3c, #f33);
  cursor: pointer;
}

.any:has(:focus-visible) {
  outline: 2px solid var(--ice);
  outline-offset: 2px;
}

/* Over the whole circle but unseen, so a click opens the browser's colour picker right there. */
.any input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  opacity: 0;
  cursor: pointer;
}

@media (pointer: coarse) {
  .picker {
    gap: 16px;
  }

  .dot {
    width: 28px;
    height: 28px;
  }

  /* The circles stay small, but a finger gets the full touch size. */
  .dot:not(.any)::after {
    content: "";
    position: absolute;
    inset: calc((28px - var(--touch)) / 2);
  }

  .any input {
    inset: calc((28px - var(--touch)) / 2);
    width: var(--touch);
    height: var(--touch);
  }

  .picker > button:not(.dot) {
    min-height: var(--touch);
  }
}
</style>
