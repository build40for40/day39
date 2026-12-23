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
        <a v-if="session.signIn !== 'off'" class="button primary wide" href="/day39/api/auth/login">Sign in</a>
        <p v-else class="notice">Sign-in isn't set up here yet. Add the WorkOS secrets, or set DEV_SIGN_IN=1 in workers/api/.dev.vars for local use.</p>
        <p v-if="session.signIn === 'local'" class="muted small">Local sign-in: you'll be signed in as one local user, for trying this on your machine.</p>
        <a class="back" href="/day39/" @click.prevent="go('/')">← What is Soundbite?</a>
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
  gap: 16px;
  height: 64px;
  padding: 0 24px;
  border-bottom: 1px solid var(--line);
  background: var(--night);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: var(--touch);
  font-weight: var(--weight-display);
  font-size: 22px;
  letter-spacing: var(--tracking-display);
  text-decoration: none;
}

.crumb {
  color: var(--muted);
  text-decoration: none;
  padding-left: 16px;
  border-left: 1px solid var(--line);
  line-height: var(--touch);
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
  min-height: calc(100vh - 64px);
  padding: 24px 16px;
}

.gate {
  width: min(100%, 420px);
  padding: 36px 32px 28px;
  display: grid;
  gap: 16px;
}

.gate-logo {
  width: 36px;
  height: 36px;
}

.gate h1 {
  font-size: 32px;
  margin-top: 4px;
}

.gate p {
  margin: 0;
}

.wide {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: var(--touch);
  padding: 0 16px;
  font-size: 15px;
  text-decoration: none;
}

.back {
  display: inline-flex;
  align-items: center;
  min-height: var(--touch);
  color: var(--ice);
  font-size: 14px;
  text-decoration: none;
}

.back:hover {
  color: var(--white);
}

@media (max-width: 560px) {
  .top {
    padding: 0 16px;
    gap: 12px;
  }

  .crumb {
    padding-left: 12px;
  }

  .who {
    display: none;
  }
}
</style>
