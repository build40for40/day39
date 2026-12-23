<script setup lang="ts">
import { onMounted, ref } from "vue";
import { me, signOut, type Me } from "./api.ts";
import Logo from "./components/Logo.vue";
import Episode from "./pages/Episode.vue";
import Home from "./pages/Home.vue";
import Landing from "./pages/Landing.vue";
import { go, route } from "./router.ts";

const session = ref<Me | null>(null);
onMounted(async () => (session.value = await me()));
</script>

<template>
  <Landing v-if="route.name === 'landing'" />

  <template v-else>
    <header class="top">
      <a class="brand" href="/day39/" @click.prevent="go('/')"><Logo /> Soundbite</a>
      <a class="cap crumb" href="/day39/studio" @click.prevent="go('/studio')">Studio</a>
      <span class="spacer" />
      <template v-if="session?.user">
        <span class="muted small who">{{ session.user.name ?? session.user.email }}</span>
        <button class="quiet small" @click="signOut">Sign out</button>
      </template>
    </header>

    <main v-if="!session" class="loading muted">Loading…</main>

    <main v-else-if="!session.user" class="signin">
      <div class="gate panel">
        <Logo class="gate-logo" />
        <h1>Sign in to the studio</h1>
        <p class="muted">Your episodes, highlights and clips are kept under your account, so only you can see and change them.</p>
        <a v-if="session.signIn !== 'off'" href="/day39/api/auth/login"><button class="primary wide">Sign in</button></a>
        <p v-else class="notice">Sign-in isn't set up here yet. Add the WorkOS secrets, or set DEV_SIGN_IN=1 in workers/api/.dev.vars for local use.</p>
        <p v-if="session.signIn === 'local'" class="muted small">Local sign-in: you'll be signed in as one local user, for trying this on your machine.</p>
        <a class="muted small back" href="/day39/" @click.prevent="go('/')">← What is Soundbite?</a>
      </div>
    </main>

    <Episode v-else-if="route.name === 'episode'" :id="route.id" :key="route.id" />
    <Home v-else />
  </template>
</template>

<style scoped>
.top {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 14px;
  height: 56px;
  padding: 0 24px;
  border-bottom: 1px solid var(--line);
  background: rgba(11, 11, 12, 0.8);
  backdrop-filter: blur(14px);
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  font-weight: 800;
  font-stretch: 115%;
  font-size: 16px;
  text-decoration: none;
}

.crumb {
  color: var(--muted);
  text-decoration: none;
  padding-left: 14px;
  border-left: 1px solid var(--line-strong);
}

.crumb:hover {
  color: var(--ink);
}

.loading {
  padding: 40px 24px;
}

.signin {
  display: grid;
  place-items: center;
  min-height: calc(100vh - 56px);
  padding: 24px;
}

.gate {
  width: min(100%, 420px);
  padding: 36px 32px 28px;
  display: grid;
  gap: 14px;
}

.gate-logo {
  width: 34px;
  height: 34px;
}

.gate h1 {
  font-size: 28px;
  margin-top: 6px;
}

.gate p {
  margin: 0;
}

.wide {
  width: 100%;
  padding: 11px;
  font-size: 15px;
}

.back {
  text-decoration: none;
  margin-top: 6px;
}

@media (max-width: 560px) {
  .who {
    display: none;
  }
}
</style>
