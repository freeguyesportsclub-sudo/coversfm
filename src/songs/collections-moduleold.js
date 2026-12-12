import { DOM } from "../core/dom.js";
import { EventBus } from "../core/event-bus.js";
import { ErrorHandler } from "../core/error-handler.js";
import { UIComponents } from "../ui/ui-components.js";
import { SupabaseHelpers } from "../services/supabase-helpers.js";
import { SongsModule } from "./songs-module.js";

const FALLBACK_ART = "assets/cover.jpeg";

function titleFromSongId(songId) {
  return String(songId || "")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase()) || "Cover collection";
}

// Apply manual collection positions while allowing unpinned covers to fill gaps.
function orderCovers(covers) {
  const getPosition = (cover) => {
    const position = Number(cover.collection_position);
    return Number.isInteger(position) && position >= 1
      ? position
      : null;
  };

  const getTimestamp = (cover) =>
    Date.parse(
      cover.song_id_assigned_at || cover.created_at || ""
    ) || 0;

  const newestFirst = (a, b) =>
    getTimestamp(b) - getTimestamp(a);

  const pinned = covers
    .filter((cover) => getPosition(cover) !== null)
    .sort(
      (a, b) =>
        getPosition(a) - getPosition(b) ||
        newestFirst(a, b)
    );

  const floating = covers
    .filter((cover) => getPosition(cover) === null)
    .sort(newestFirst);

  const ordered = [];
  let floatingIndex = 0;

  for (const cover of pinned) {
    const targetPosition = getPosition(cover);

    // Fill empty positions before placing the manually positioned cover.
    while (
      ordered.length < targetPosition - 1 &&
      floatingIndex < floating.length
    ) {
      ordered.push(floating[floatingIndex]);
      floatingIndex += 1;
    }

    ordered.push(cover);
  }

  // Append any remaining unpinned covers.
  while (floatingIndex < floating.length) {
    ordered.push(floating[floatingIndex]);
    floatingIndex += 1;
  }

  return ordered;
}

export const CollectionsModule = (() => {
  let collections = [];
  let currentCollectionId = null;

  async function loadCollections() {
    const targets = [
      DOM.collectionGrid,
      DOM.featuredCollections
    ].filter(Boolean);

    if (!targets.length) return [];

    targets.forEach((container) =>
      container.replaceChildren(UIComponents.createLoader())
    );

    try {
      const { data, error } = await SupabaseHelpers.execute(
        "song_collections",
        () =>
          supabaseClient
            .from("song_collections")
            .select(
              "song_id,title,artist_name,cover_image,cover_count,lyricist,composer"
            )
            .order("title", { ascending: true })
      );

      if (error) throw error;

      collections = data || [];

      targets.forEach((container) =>
        renderCollectionCards(container, collections)
      );

      return collections;
    } catch (error) {
      targets.forEach((container) =>
        container.replaceChildren(
          UIComponents.createEmptyState(
            "Collections could not be loaded. Please try again."
          )
        )
      );

      ErrorHandler.handle(
        error,
        "Failed to load cover collections",
        { module: "CollectionsModule" }
      );

      return [];
    }
  }

  function renderCollectionCards(container, items) {
    container.replaceChildren();

    if (!items.length) {
      container.appendChild(
        UIComponents.createEmptyState("No cover collections yet")
      );
      return;
    }

    const fragment = document.createDocumentFragment();

    items.forEach((collection) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "collection-card";

      const displayTitle =
        collection.title || titleFromSongId(collection.song_id);

      card.setAttribute(
        "aria-label",
        `Open ${displayTitle}, ${collection.cover_count} covers`
      );

      const artworkWrap = document.createElement("span");
      artworkWrap.className = "collection-artwork-wrap";

      const artwork = document.createElement("img");
      artwork.className = "collection-card-artwork";
      artwork.src = collection.cover_image || FALLBACK_ART;
      artwork.alt = `${displayTitle} artwork`;
      artwork.loading = "lazy";

      artwork.addEventListener("error", () => {
        artwork.src = FALLBACK_ART;
        artwork.onerror = null;
      });

      const openIcon = document.createElement("span");
      openIcon.className = "collection-card-open-icon";
      openIcon.setAttribute("aria-hidden", "true");
      openIcon.textContent = "▶";

      artworkWrap.append(artwork, openIcon);

      const title = document.createElement("span");
      title.className = "collection-card-title";
      title.textContent = displayTitle;

      const artist = document.createElement("span");
      artist.className = "collection-card-artist";
      artist.textContent =
        collection.artist_name || "Original artist unavailable";

      const count = document.createElement("span");
      count.className = "collection-card-count";
      count.textContent =
        `${collection.cover_count} ${
          Number(collection.cover_count) === 1
            ? "cover"
            : "covers"
        }`;

      card.append(artworkWrap, title, artist, count);

      card.addEventListener("click", () =>
        openCollection(collection.song_id)
      );

      fragment.appendChild(card);
    });

    container.appendChild(fragment);
  }

  async function openCollection(songId, options = {}) {
    if (!songId || !DOM.collectionDetail) return;

    currentCollectionId = songId;

    DOM.allSongsView?.classList.remove("hidden");
    document.getElementById("home-view")?.classList.add("hidden");
    document.getElementById("site-hero")?.classList.add("hidden");
    document.getElementById("artist-profile-view")?.classList.add("hidden");

    if (DOM.allSongsTitle) {
      DOM.allSongsTitle.textContent = "Cover Collections";
    }

    DOM.collectionGrid?.classList.add("hidden");
    DOM.collectionDetail.classList.remove("hidden");
    DOM.allSongsList?.classList.add("hidden");
    DOM.allArtistsList?.classList.add("hidden");

    DOM.collectionDetail.replaceChildren();

    if (!options.fromHistory) {
      history.pushState(
        { collectionId: songId },
        "",
        `#collection/${encodeURIComponent(songId)}`
      );
    }

    const back = document.createElement("button");
    back.type = "button";
    back.className = "artist-profile-back-btn";
    back.innerHTML = "← <span>All collections</span>";

    back.addEventListener("click", showCollectionList);

    DOM.collectionDetail.appendChild(back);

    const loading = document.createElement("div");
    loading.className = "collection-loading";
    loading.appendChild(UIComponents.createLoader());

    DOM.collectionDetail.appendChild(loading);

    try {
      const [metadataResult, coversResult] = await Promise.all([
        supabaseClient
          .from("song_collections")
          .select(
            "song_id,title,artist_name,cover_image,cover_count,lyricist,composer"
          )
          .eq("song_id", songId)
          .maybeSingle(),

        SupabaseHelpers.execute(
          `collection_covers_${songId}`,
          () =>
            supabaseClient
              .from("songs")
              .select("*")
              .eq("song_id", songId)
              .eq("status", "approved")
              .order("created_at", { ascending: false })
        )
      ]);

      if (metadataResult.error) throw metadataResult.error;
      if (coversResult.error) throw coversResult.error;

      if (currentCollectionId !== songId) return;

      // Apply manual collection ordering before rendering or creating the queue.
      const covers = orderCovers(coversResult.data || []);

      const metadata =
        metadataResult.data ||
        collections.find((item) => item.song_id === songId) ||
        {};

      renderCollectionDetail(metadata, covers);

    } catch (error) {
      const message = document.createElement("p");
      message.className = "collection-message";
      message.textContent =
        "This collection could not be loaded. Please try again.";

      loading.replaceWith(message);

      ErrorHandler.handle(
        error,
        "Failed to load cover collection",
        { module: "CollectionsModule" }
      );
    }
  }

  function renderCollectionDetail(metadata, covers) {
    if (!DOM.collectionDetail) return;

    const back = DOM.collectionDetail.querySelector(
      ".artist-profile-back-btn"
    );

    DOM.collectionDetail.replaceChildren();

    if (back) {
      DOM.collectionDetail.appendChild(back);
    }

    const hero = document.createElement("div");
    hero.className = "collection-detail-hero";

    const artwork = document.createElement("img");
    artwork.src = metadata.cover_image || FALLBACK_ART;
    artwork.alt =
      `${metadata.title || titleFromSongId(currentCollectionId)} artwork`;

    artwork.addEventListener("error", () => {
      artwork.src = FALLBACK_ART;
      artwork.onerror = null;
    });

    const details = document.createElement("div");
    details.className = "collection-detail-meta";

    const title = document.createElement("h2");
    title.className = "section-title";
    title.textContent =
      metadata.title || titleFromSongId(currentCollectionId);

    const artist = document.createElement("p");
    artist.className = "section-subtitle";
    artist.textContent =
      metadata.artist_name || "Original artist unavailable";

    const count = document.createElement("p");
    count.className =
      "section-subtitle collection-cover-count";

    count.textContent =
      `${covers.length} ${
        covers.length === 1 ? "cover" : "covers"
      }`;

    details.append(title, artist);

    const credits = document.createElement("div");
    credits.className = "collection-credits";

    [
      ["Lyricist", metadata.lyricist],
      ["Composer", metadata.composer]
    ].forEach(([label, value]) => {
      if (!value) return;

      const credit = document.createElement("p");
      credit.className = "collection-credit";

      const creditLabel = document.createElement("span");
      creditLabel.className = "collection-credit-label";
      creditLabel.textContent = `${label}: `;

      const creditValue = document.createElement("span");
      creditValue.textContent = value;

      credit.append(creditLabel, creditValue);
      credits.appendChild(credit);
    });

    details.append(credits, count);

    hero.append(artwork, details);
    DOM.collectionDetail.appendChild(hero);

    const list = document.createElement("div");
    list.className = "release-list collection-cover-list";

    DOM.collectionDetail.appendChild(list);

    if (!covers.length) {
      list.appendChild(
        UIComponents.createEmptyState(
          "No approved covers are available in this collection yet"
        )
      );
      return;
    }

    // Both the player queue and visible list use the same ordered array.
    EventBus.emit("player:setQueue", covers);

    SongsModule.renderSongRows(list, covers);
  }

  async function showCollectionList() {
    currentCollectionId = null;

    if (location.hash.startsWith("#collection/")) {
      history.replaceState(
        { collections: true },
        "",
        `${location.pathname}${location.search}#collections`
      );
    }

    DOM.collectionDetail?.classList.add("hidden");
    DOM.collectionGrid?.classList.remove("hidden");
    DOM.allSongsList?.classList.add("hidden");
    DOM.allArtistsList?.classList.add("hidden");

    if (!collections.length) {
      await loadCollections();
    }
  }

  async function showCollectionView() {
    if (DOM.allSongsTitle) {
      DOM.allSongsTitle.textContent = "Cover Collections";
    }

    DOM.allSongsList?.classList.add("hidden");
    DOM.allArtistsList?.classList.add("hidden");
    DOM.collectionDetail?.classList.add("hidden");
    DOM.collectionGrid?.classList.remove("hidden");

    if (!collections.length) {
      await loadCollections();
    }

    window.scrollTo({
      top: 0,
      behavior: "instant"
    });
  }

  function handleHistory() {
    const match = location.hash.match(/^#collection\/(.+)$/);

    if (match) {
      const songId = decodeURIComponent(match[1]);

      if (currentCollectionId !== songId) {
        openCollection(songId, { fromHistory: true });
      }

    } else if (currentCollectionId) {
      currentCollectionId = null;

      DOM.collectionDetail?.classList.add("hidden");
      DOM.collectionGrid?.classList.remove("hidden");
    }
  }

  window.addEventListener("popstate", handleHistory);

  return {
    loadCollections,
    showCollectionView,
    openCollection,
    showCollectionList,
    handleHistory
  };
})();