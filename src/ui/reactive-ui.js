import { EventBus } from "../core/event-bus.js";

import { DOM } from "../core/dom.js";

import { AppState } from "../core/app-state.js";

import { toast } from "./toast.js";

import {
  openCreatorOnboardingModal,
} from "../auth/auth-helpers.js";

function closeCreatorOnboarding() {
  DOM.creatorOnboardingModal?.classList.add(
    "hidden"
  );

  DOM.creatorOnboardingModal?.setAttribute(
    "aria-hidden",
    "true"
  );
}

export function showPage(page) {
  if (page === "dashboard") {
    DOM.homePage?.classList.add("hidden");

    DOM.dashboardPage?.classList.remove("hidden");
  } else {
    DOM.homePage?.classList.remove("hidden");

    DOM.dashboardPage?.classList.add("hidden");
  }
}

function syncNavbar() {
    /*
  |--------------------------------------------------------------------------
  | Transitional State Resolution
  |--------------------------------------------------------------------------
  */

  const authState =
    AppState.get("auth");

  const creatorState =
    AppState.get("creator");

  const legacyUser =
    AppState.get("user");

  /*
  |--------------------------------------------------------------------------
  | Auth Domain
  |--------------------------------------------------------------------------
  */

  const authenticated =
    authState?.authenticated ||
    !!legacyUser;

  const user =
    authState?.user || legacyUser;

  /*
  |--------------------------------------------------------------------------
  | Creator Domain
  |--------------------------------------------------------------------------
  */

  const creatorProfile =
    creatorState?.profile;

  const isPendingCreator =
    creatorProfile?.approval_status ===
    "pending";

  if (authenticated) {
    DOM.openAuthBtn?.classList.add("hidden");

    DOM.logoutBtn?.classList.remove("hidden");

    if (DOM.artistCtaBtn) {
      DOM.artistCtaBtn.textContent = "Dashboard";
    }

    if (DOM.heroArtistBtn) {
      DOM.heroArtistBtn.textContent = "Dashboard";
    }

    const mobileCtaBtn = document.getElementById(
      "mobile-artist-cta-btn"
    );

    if (mobileCtaBtn) {
      mobileCtaBtn.textContent = "Dashboard";
      mobileCtaBtn.classList.add("text-mode");
    }
  } else {
    DOM.openAuthBtn?.classList.remove("hidden");

    DOM.logoutBtn?.classList.add("hidden");

    if (DOM.artistCtaBtn) {
      DOM.artistCtaBtn.innerHTML =
        'Join Lovify <span class="arrow">↗</span>';
    }

    if (DOM.heroArtistBtn) {
      DOM.heroArtistBtn.textContent = "Join As Artist";
    }

    const mobileCtaBtn = document.getElementById(
      "mobile-artist-cta-btn"
    );

    if (mobileCtaBtn) {
      mobileCtaBtn.textContent = "↗";
      mobileCtaBtn.classList.remove("text-mode");
    }
  }

  const dashboardUserName = document.getElementById(
    "dashboard-user-name"
  );

  if (dashboardUserName) {
    dashboardUserName.textContent =
      creatorProfile?.artist_name ||
      user?.email ||
      "";
  }

if (isPendingCreator) {
  DOM.creatorPendingState?.classList.remove(
    "hidden"
  );

  if (
    !sessionStorage.getItem(
      "creator_pending_toast"
    )
  ) {
    toast(
      "Your artist profile is under review"
    );

    sessionStorage.setItem(
      "creator_pending_toast",
      "true"
    );
  }
} else {
  DOM.creatorPendingState?.classList.add(
    "hidden"
  );
}
}

EventBus.on("state:user", () => {
  syncNavbar();
});

EventBus.on("state:auth", () => {
  syncNavbar();
});

EventBus.on("state:creator", () => {
  syncNavbar();
});

/*
|--------------------------------------------------------------------------
| Creator Lifecycle Events
|--------------------------------------------------------------------------
*/

EventBus.on(
  "creator:missing-profile",
  () => {
    openCreatorOnboardingModal();
  }
);

EventBus.on(
  "creator:profile-loaded",
  () => {
    closeCreatorOnboarding();
  }
);

DOM.closeCreatorOnboardingBtn?.addEventListener(
  "click",
  closeCreatorOnboarding
);
