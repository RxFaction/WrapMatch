import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  emptyProfile,
  validate,
  digits,
  type Profile,
  type Match,
  type Scope,
} from "../shared/core";
import { countries, countryByName } from "../shared/location";
import {
  request,
  savedToken,
  remember,
  forget,
  publicMessage,
  PublicError,
  serviceAvailable,
} from "./api";
import { defaultLanguage, languages, extract, recognize } from "./ocr";
import { Wave, Mark, Lock, UploadIcon } from "./artwork";
import { publicShareUrl, shareWrapMatch } from "./share";
import t from "./locales/en.json";
import "./style.css";
const countryOptions = [
  ...countries.filter((c) => c.name === "United States"),
  ...countries.filter((c) => c.name !== "United States"),
];
const contact = "https://joshswebsolutions.com/#contact";
type Page =
  | "home"
  | "add"
  | "review"
  | "profile"
  | "results"
  | "privacy"
  | "about";
const paths: Record<Page, string> = {
  home: "/",
  add: "/add",
  review: "/review",
  profile: "/profile",
  results: "/matches",
  privacy: "/privacy",
  about: "/about",
};
const pageAtPath = (): Page =>
  (Object.keys(paths) as Page[]).find((p) => paths[p] === location.pathname) ||
  "home";
const draft = (): Profile => ({ ...emptyProfile(), participating: false });
const editable = (profile: Profile): Profile => ({
  ...profile,
  songs: Array.from(
    { length: 5 },
    (_, i) => profile.songs[i] || { title: "", artist: "" },
  ),
});
const fill = (value: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce(
    (s, [key, v]) => s.replaceAll(`{${key}}`, String(v)),
    value,
  );
type SetProfile = React.Dispatch<React.SetStateAction<Profile>>;
function Stepper({ page }: { page: Page }) {
  const active = page === "add" ? 0 : page === "review" ? 1 : 2;
  return (
    <ol className="stepper" aria-label={t.steps.label}>
      {[t.steps.add, t.steps.review, t.steps.profile].map((step, i) => (
        <li
          key={step}
          className={i === active ? "current" : i < active ? "complete" : ""}
          aria-current={i === active ? "step" : undefined}
        >
          <span aria-hidden="true">{i < active ? "✓" : i + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  );
}
function MusicEditor({ p, setP }: { p: Profile; setP: SetProfile }) {
  const [songsOpen, setSongsOpen] = useState(p.songs.some((s) => s.title));
  const [detailsOpen, setDetailsOpen] = useState(
    Boolean(p.genres.length || p.minutes !== null),
  );
  const update = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setP((old) => ({ ...old, [key]: value }));
  const move = (kind: "artists" | "songs", i: number) =>
    setP((old) => {
      const list = [...old[kind]];
      [list[i - 1], list[i]] = [list[i], list[i - 1]];
      return { ...old, [kind]: list };
    });
  return (
    <>
      <fieldset className="music-section">
        <legend className="sr-only">{t.review.artistTitle}</legend>
        <div className="section-heading">
          <span className="section-label">{t.review.artistEyebrow}</span>
          <h2>{t.review.artistTitle}</h2>
          <p>{t.review.artistHint}</p>
        </div>
        <div className="ranked-list">
          {p.artists.map((artist, i) => (
            <div className="music-row" key={i}>
              <span className="rank" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <label className="sr-only" htmlFor={`artist-${i}`}>
                {fill(t.review.artistLabel, { rank: i + 1 })}
              </label>
              <input
                id={`artist-${i}`}
                dir="auto"
                maxLength={120}
                required
                autoComplete="off"
                placeholder={t.review.artistPlaceholder}
                value={artist}
                onChange={(e) =>
                  update(
                    "artists",
                    p.artists.map((a, j) => (j === i ? e.target.value : a)),
                  )
                }
              />
              <button
                type="button"
                className="reorder"
                disabled={i === 0}
                aria-label={fill(t.review.moveArtist, { rank: i + 1 })}
                onClick={() => move("artists", i)}
              >
                {t.nav.up}
              </button>
            </div>
          ))}
        </div>
      </fieldset>
      <details
        className="music-section accordion"
        open={songsOpen}
        onToggle={(e) => setSongsOpen(e.currentTarget.open)}
      >
        <summary>
          <span>
            <span className="section-label">{t.review.songsEyebrow}</span>
            <span className="summary-title">{t.review.songsTitle}</span>
          </span>
          <span className="optional-label">
            {t.nav.optional}
            <span className="accordion-symbol" aria-hidden="true" />
          </span>
        </summary>
        <p>{t.review.songsHint}</p>
        <div className="ranked-list songs-list">
          {p.songs.map((song, i) => (
            <div className="song-row" key={i}>
              <span className="rank" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="song-inputs">
                <label className="sr-only" htmlFor={`song-${i}`}>
                  {fill(t.review.songTitle, { rank: i + 1 })}
                </label>
                <input
                  id={`song-${i}`}
                  dir="auto"
                  maxLength={160}
                  value={song.title}
                  placeholder={t.review.songPlaceholder}
                  onChange={(e) =>
                    update(
                      "songs",
                      p.songs.map((s, j) =>
                        j === i ? { ...s, title: e.target.value } : s,
                      ),
                    )
                  }
                />
                <label className="sr-only" htmlFor={`song-artist-${i}`}>
                  {fill(t.review.songArtist, { rank: i + 1 })}
                </label>
                <input
                  className="song-artist-input"
                  id={`song-artist-${i}`}
                  dir="auto"
                  maxLength={120}
                  value={song.artist}
                  placeholder={t.review.songArtistPlaceholder}
                  onChange={(e) =>
                    update(
                      "songs",
                      p.songs.map((s, j) =>
                        j === i ? { ...s, artist: e.target.value } : s,
                      ),
                    )
                  }
                />
              </div>
              <button
                type="button"
                className="reorder"
                disabled={i === 0}
                aria-label={fill(t.review.moveSong, { rank: i + 1 })}
                onClick={() => move("songs", i)}
              >
                {t.nav.up}
              </button>
            </div>
          ))}
        </div>
      </details>
      <details
        className="music-section accordion"
        open={detailsOpen}
        onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
      >
        <summary>
          <span>
            <span className="section-label">{t.review.extrasEyebrow}</span>
            <span className="summary-title">{t.review.detailsTitle}</span>
          </span>
          <span className="optional-label">
            {t.nav.optional}
            <span className="accordion-symbol" aria-hidden="true" />
          </span>
        </summary>
        <p>{t.review.detailsHint}</p>
        <label className="field">
          {t.review.genres}
          <textarea
            rows={4}
            dir="auto"
            value={p.genres.join("\n")}
            aria-label={t.review.genres}
            aria-describedby="genre-help"
            onChange={(e) => update("genres", e.target.value.split("\n"))}
            onBlur={() =>
              update(
                "genres",
                p.genres.filter((g) => g.trim()),
              )
            }
          />
          <small id="genre-help">{t.review.genresHint}</small>
        </label>
        <label className="field">
          {t.review.minutes}
          <input
            inputMode="numeric"
            value={p.minutes ?? ""}
            aria-label={t.review.minutes}
            aria-describedby="minutes-help"
            onChange={(e) =>
              update(
                "minutes",
                e.target.value === "" ? null : Number(digits(e.target.value)),
              )
            }
          />
          <small id="minutes-help">{t.review.minutesHint}</small>
        </label>
      </details>
    </>
  );
}
function ProfileEditor({
  p,
  setP,
  editing,
  onPrivacy,
}: {
  p: Profile;
  setP: SetProfile;
  editing: boolean;
  onPrivacy: () => void;
}) {
  const update = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setP((old) => ({ ...old, [key]: value }));
  const [locationOpen, setLocationOpen] = useState(
    Boolean(p.country || p.region || p.city || p.showLocation),
  );
  const [contactOpen, setContactOpen] = useState(
    Boolean(p.instagram || p.shareContact || p.email || p.shareEmail),
  );
  return (
    <>
      <fieldset className="profile-section">
        <legend className="sr-only">{t.profile.name}</legend>
        <label className="field">
          {t.profile.name}
          <input
            dir="auto"
            required
            maxLength={60}
            autoComplete="nickname"
            placeholder={t.profile.namePlaceholder}
            value={p.name}
            onChange={(e) => update("name", e.target.value)}
            aria-label={t.profile.name}
            aria-describedby="name-help"
          />
          <small id="name-help">{t.profile.nameHint}</small>
        </label>
      </fieldset>
      <details
        className="profile-section accordion"
        open={locationOpen}
        onToggle={(e) => setLocationOpen(e.currentTarget.open)}
      >
        <summary>
          <span className="summary-title">{t.profile.locationTitle}</span>
          <span className="optional-label">
            {t.nav.optional}
            <span className="accordion-symbol" aria-hidden="true" />
          </span>
        </summary>
        <p>{t.profile.locationHint}</p>
        <div className="location-fields">
          <label className="field">
            {t.profile.country}
            <select
              value={p.country}
              onChange={(e) =>
                setP((old) => ({
                  ...old,
                  country: e.target.value,
                  region: "",
                  city: "",
                }))
              }
            >
              <option value="">{t.profile.chooseCountry}</option>
              {p.country && !countryByName(p.country) && (
                <option value={p.country} disabled>
                  {fill(t.profile.previous, { value: p.country })}
                </option>
              )}
              {countryOptions.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            {t.profile.region}
            <select
              value={p.region}
              disabled={!countryByName(p.country)}
              onChange={(e) =>
                setP((old) => ({ ...old, region: e.target.value, city: "" }))
              }
            >
              <option value="">{t.profile.chooseRegion}</option>
              {p.region &&
                !countryByName(p.country)?.regions.includes(p.region) && (
                  <option value={p.region} disabled>
                    {fill(t.profile.previous, { value: p.region })}
                  </option>
                )}
              {(countryByName(p.country)?.regions || []).map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          {t.profile.city}
          <input
            dir="auto"
            maxLength={80}
            autoComplete="off"
            disabled={!countryByName(p.country)?.regions.includes(p.region)}
            value={p.city}
            onChange={(e) => update("city", e.target.value)}
            aria-label={t.profile.city}
            aria-describedby="city-help"
          />
          <small id="city-help">{t.profile.cityHint}</small>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={p.showLocation}
            onChange={(e) => update("showLocation", e.target.checked)}
          />
          <span>{t.profile.showLocation}</span>
        </label>
      </details>
      <details
        className="profile-section accordion"
        open={contactOpen}
        onToggle={(e) => setContactOpen(e.currentTarget.open)}
      >
        <summary>
          <span className="summary-title">{t.profile.contactTitle}</span>
          <span className="optional-label">
            {t.nav.optional}
            <span className="accordion-symbol" aria-hidden="true" />
          </span>
        </summary>
        <p>{t.profile.contactHint}</p>
        <label className="field">
          {t.profile.instagram}
          <div className="handle-input">
            <span aria-hidden="true">@</span>
            <input
              dir="auto"
              maxLength={31}
              autoComplete="off"
              aria-label={t.profile.instagram}
              placeholder={t.profile.instagramPlaceholder}
              value={p.instagram}
              onChange={(e) =>
                setP((old) => ({
                  ...old,
                  instagram: e.target.value,
                  shareContact: e.target.value ? old.shareContact : false,
                }))
              }
            />
          </div>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={p.shareContact}
            onChange={(e) => update("shareContact", e.target.checked)}
          />
          <span>
            {t.profile.shareContact}
            <small>{t.profile.shareContactHint}</small>
          </span>
        </label>
        <label className="field">
          {t.profile.email}
          <input
            type="email"
            dir="ltr"
            maxLength={254}
            autoComplete="off"
            placeholder={t.profile.emailPlaceholder}
            value={p.email || ""}
            onChange={(event) =>
              setP((old) => ({
                ...old,
                email: event.target.value,
                shareEmail: event.target.value ? old.shareEmail : false,
              }))
            }
          />
          <small>{t.profile.emailHint}</small>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={p.shareEmail === true}
            onChange={(event) => update("shareEmail", event.target.checked)}
          />
          <span>
            {t.profile.shareEmail}
            <small>{t.profile.shareContactHint}</small>
          </span>
        </label>
      </details>
      <fieldset className="profile-section consent-section">
        <legend>{t.profile.choicesTitle}</legend>
        <label className="check">
          <input
            type="checkbox"
            required
            checked={p.adult}
            onChange={(e) => update("adult", e.target.checked)}
          />
          <span>{t.profile.adult}</span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            required={!editing}
            checked={p.participating}
            onChange={(e) => update("participating", e.target.checked)}
          />
          <span>
            {t.profile.participate}
            <small>{t.profile.participateHint}</small>
          </span>
        </label>
        <p className="privacy-note">
          {t.profile.privacyIntro}{" "}
          <button type="button" className="text-button" onClick={onPrivacy}>
            {t.profile.privacyLink}
          </button>
          .
        </p>
      </fieldset>
    </>
  );
}
function MatchCard({
  match,
  lead,
  prioritizeContact = false,
}: {
  match: Match;
  lead: boolean;
  prioritizeContact?: boolean;
}) {
  return (
    <article className={`match-card ${lead ? "match-card--lead" : ""}`}>
      <div className="match-card-header">
        <span className="person-initial" aria-hidden="true">
          {Array.from(match.name)[0]}
        </span>
        <div>
          <p className="section-label">
            {lead
              ? prioritizeContact
                ? t.results.priorityLead
                : t.results.lead
              : t.results.other}
          </p>
          <h2 dir="auto">{match.name}</h2>
          {match.location && (
            <p className="match-location" dir="auto">
              {match.location}
            </p>
          )}
        </div>
        <span className="match-note" aria-hidden="true">
          ♫
        </span>
      </div>
      <h3>
        {fill(t.results.shared, { count: match.evidence.artists.length })}
      </h3>
      <ul className="shared-artists">
        {match.evidence.artists.map((a) => (
          <li key={a.name}>
            <span dir="auto" className="shared-name">
              {a.name}
            </span>
            <span className="rank-pair">
              <span>{fill(t.results.youRank, { rank: a.a })}</span>
              <span>{fill(t.results.theirRank, { rank: a.b })}</span>
            </span>
            {a.a === 1 && a.b === 1 && (
              <span className="shared-badge">{t.results.bothFirst}</span>
            )}
          </li>
        ))}
      </ul>
      {match.evidence.songs.length > 0 && (
        <div className="shared-extras">
          <h4>{t.results.songOverlap}</h4>
          <p dir="auto">
            {match.evidence.songs.map((s) => s.title).join(" · ")}
          </p>
          <small>{t.results.titleOnly}</small>
        </div>
      )}
      {match.evidence.genres.length > 0 && (
        <div className="shared-extras">
          <h4>{t.results.genres}</h4>
          <p dir="auto">{match.evidence.genres.join(" · ")}</p>
        </div>
      )}
      <p className="coverage">
        {match.evidence.coverage.songs || match.evidence.coverage.genres
          ? fill(t.results.coverage, {
              songs: match.evidence.coverage.songs,
              genres: match.evidence.coverage.genres,
            })
          : t.results.coverageArtists}
      </p>
      {match.instagram && (
        <a
          className="contact-link"
          href={`https://www.instagram.com/${encodeURIComponent(match.instagram)}/`}
          rel="noopener noreferrer"
          target="_blank"
        >
          {fill(t.results.instagram, { handle: match.instagram })}
        </a>
      )}
      {match.email && (
        <a
          className="contact-link"
          href={`mailto:${encodeURIComponent(match.email)}`}
        >
          {fill(t.results.email, { email: match.email })}
        </a>
      )}
    </article>
  );
}
function App() {
  const [page, setPage] = useState<Page>(pageAtPath),
    [infoBack, setInfoBack] = useState<Page>("home"),
    [p, setP] = useState<Profile>(draft),
    [savedProfile, setSavedProfile] = useState<Profile | null>(null),
    [token, setToken] = useState(""),
    [editing, setEditing] = useState(false),
    [results, setResults] = useState<Match[]>([]),
    [matchesReady, setMatchesReady] = useState(false),
    [scope, setScope] = useState<Scope>("global"),
    [prioritizeContact, setPrioritizeContact] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [language, setLanguage] = useState(defaultLanguage),
    [raw, setRaw] = useState(""),
    [progress, setProgress] = useState<number | null>(null),
    [showLink, setShowLink] = useState(false),
    [showShareUrl, setShowShareUrl] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false);
  const current = savedProfile || p;
  const focusedPage = useRef(page);
  const heading = useRef<HTMLHeadingElement>(null),
    alert = useRef<HTMLDivElement>(null),
    abort = useRef<AbortController | null>(null),
    dialog = useRef<HTMLDialogElement>(null),
    linkInput = useRef<HTMLInputElement>(null);
  const go = (next: Page, replace = false) => {
    if (
      (next === "privacy" || next === "about") &&
      page !== "privacy" &&
      page !== "about"
    )
      setInfoBack(page);
    if (next !== "add") {
      abort.current?.abort();
      setProgress(null);
    }
    setError("");
    setNotice("");
    setPage(next);
    if (next === page) {
      heading.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    history[replace ? "replaceState" : "pushState"](
      { page: next },
      "",
      paths[next] + (token ? `#manage=${token}` : ""),
    );
  };
  useEffect(() => {
    if (focusedPage.current !== page) {
      heading.current?.focus({ preventScroll: true });
      focusedPage.current = page;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
    document.title = `${page === "home" ? t.tagline : page === "add" ? t.add.title : page === "review" ? t.review.title : page === "profile" ? t.profile.title : page === "results" ? t.results.title : page === "privacy" ? t.nav.privacy : t.nav.about} · ${t.brand}`;
  }, [page]);
  useEffect(() => {
    if (error && !confirmDelete) alert.current?.focus();
  }, [error, confirmDelete]);
  useEffect(() => {
    const d = dialog.current;
    if (confirmDelete && !d?.open) d?.showModal();
    else if (!confirmDelete && d?.open) d.close();
  }, [confirmDelete]);
  useEffect(() => {
    const back = () => {
      abort.current?.abort();
      setError("");
      setNotice("");
      setPage(pageAtPath());
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    let active = true;
    const key = savedToken();
    if (key) {
      setBusy(true);
      request("read", key)
        .then(async (r) => {
          if (!active) return;
          setToken(key);
          setP(editable(r.profile!));
          setSavedProfile(r.profile!);
          if (!["privacy", "about"].includes(pageAtPath())) {
            setPage("results");
            history.replaceState(
              { page: "results" },
              "",
              `${paths.results}#manage=${key}`,
            );
            try {
              const found = await request("matches", key);
              if (active) {
                setResults(found.matches || []);
                setMatchesReady(true);
              }
            } catch (e) {
              if (active) setError(publicMessage(e));
            }
          }
        })
        .catch((e) => {
          if (!active) return;
          if (e instanceof PublicError && e.kind === "authorization") {
            forget();
            if (pageAtPath() === "results") {
              setPage("home");
              history.replaceState({}, "", "/");
            }
          }
          setError(publicMessage(e));
        })
        .finally(() => {
          if (active) setBusy(false);
        });
    }
    return () => {
      active = false;
      abort.current?.abort();
    };
  }, []);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (e) {
      setError(publicMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const begin = (next: "add" | "review") => {
    setEditing(Boolean(token));
    go(next);
  };
  const refresh = async (next = scope, contactFirst = prioritizeContact) => {
    setMatchesReady(false);
    setResults([]);
    await run(async () => {
      const r = await request("matches", token, undefined, next, contactFirst);
      setResults(r.matches || []);
      setMatchesReady(true);
    });
  };
  const openResults = () => {
    go("results");
    if (!matchesReady && token) void refresh();
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      const checked = validate(p),
        r = await request(editing ? "update" : "create", token, checked),
        key = r.token || token;
      if (r.token) {
        remember(key);
        setToken(key);
      }
      setP(editable(r.profile!));
      setSavedProfile(r.profile!);
      setScope("global");
      setResults([]);
      setMatchesReady(false);
      setEditing(false);
      setPage("results");
      history.pushState(
        { page: "results" },
        "",
        `${paths.results}#manage=${key}`,
      );
      setNotice(t.results.saved);
      const found = await request(
        "matches",
        key,
        undefined,
        "global",
        prioritizeContact,
      );
      setResults(found.matches || []);
      setMatchesReady(true);
    });
  };
  const reviewNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      validate({
        ...p,
        name: "Music review",
        adult: true,
        country: "",
        region: "",
        city: "",
        instagram: "",
        shareContact: false,
        email: "",
        shareEmail: false,
      });
      go("profile");
    } catch (e) {
      setError(publicMessage(e));
    }
  };
  async function read(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    setNotice("");
    const list = Array.from(files);
    if (
      list.length > 4 ||
      list.some(
        (f) =>
          f.size > 12 * 1024 * 1024 ||
          !["image/png", "image/jpeg", "image/webp"].includes(f.type),
      )
    ) {
      setError(t.add.invalid);
      return;
    }
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setRaw("");
    setProgress(0);
    try {
      const text = await recognize(
        list,
        language,
        setProgress,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setRaw(text);
        setNotice(text.trim() ? t.add.complete : t.add.failure);
      }
    } catch {
      if (!controller.signal.aborted) setError(t.add.failure);
    } finally {
      if (abort.current === controller) setProgress(null);
    }
  }
  const apply = () => {
    const fields = extract(raw);
    if (
      !(
        fields.artists.length +
        fields.songs.length +
        fields.genres.length +
        Number(fields.minutes !== null)
      )
    ) {
      setError(t.add.none);
      return;
    }
    setP((old) => ({
      ...old,
      artists: fields.artists.length
        ? [...fields.artists, ...old.artists.slice(fields.artists.length)]
        : old.artists,
      songs: fields.songs.length
        ? [...fields.songs, ...old.songs.slice(fields.songs.length)]
        : old.songs,
      genres: fields.genres.length ? fields.genres : old.genres,
      minutes: fields.minutes ?? old.minutes,
    }));
    go("review");
    setNotice(t.add.applied);
  };
  const privateLink = `${location.origin}/#manage=${token}`;
  const share = async () => {
    const outcome = await shareWrapMatch(t.results.shareText);
    if (outcome === "copied") setNotice(t.results.shareCopied);
    if (outcome === "manual") setShowShareUrl(true);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(privateLink);
      setNotice(t.return.copied);
    } catch {
      setShowLink(true);
      setNotice(t.return.copyFailure);
      requestAnimationFrame(() => {
        linkInput.current?.focus();
        linkInput.current?.select();
      });
    }
  };
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([privateLink], { type: "text/plain" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "wrapmatch-private-link.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const remove = async () =>
    run(async () => {
      await request("delete", token);
      forget();
      setToken("");
      setP(draft());
      setSavedProfile(null);
      setResults([]);
      setConfirmDelete(false);
      setPage("home");
      history.replaceState({}, "", "/");
      setNotice(t.manage.deleted);
    });
  const returnCard = (
    <aside className="return-card">
      <div className="return-card-top">
        <span className="return-icon">
          <Lock />
        </span>
        <div>
          <h2>{t.return.title}</h2>
          <p>{t.return.short}</p>
        </div>
      </div>
      <div className="return-actions">
        <button
          className="button button--secondary"
          disabled={!token}
          onClick={copy}
        >
          {t.return.copy}
        </button>
        <button
          className="button button--quiet"
          disabled={!token}
          onClick={download}
        >
          {t.return.save}
        </button>
      </div>
      <details
        className="return-details"
        open={showLink}
        onToggle={(e) => setShowLink(e.currentTarget.open)}
      >
        <summary>{t.return.show}</summary>
        <label className="field">
          {t.return.label}
          <input
            ref={linkInput}
            readOnly
            value={token ? privateLink : ""}
            dir="ltr"
            onFocus={(e) => e.target.select()}
          />
        </label>
        <p>{t.return.loss}</p>
      </details>
    </aside>
  );
  const title = (eyebrow: string, text: string, description: string) => (
    <div className="page-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h1 ref={heading} tabIndex={-1}>
        {text}
      </h1>
      <p className="page-description">{description}</p>
    </div>
  );
  return (
    <>
      <a
        href="#main-content"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        {t.nav.skip}
      </a>
      <header className="site-header">
        <a
          className="wordmark"
          href="/"
          aria-label={t.nav.home}
          onClick={(e) => {
            e.preventDefault();
            go("home");
          }}
        >
          <Mark />
          {t.brand}
          <span className="brand-year">2026</span>
        </a>
        <nav aria-label={t.nav.menu}>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              go("about");
            }}
          >
            {t.nav.about}
          </a>
          {token && (
            <a
              href="/matches"
              onClick={(e) => {
                e.preventDefault();
                go("results");
              }}
            >
              {t.nav.matches}
            </a>
          )}
        </nav>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className={`main-content page-${page}`}
      >
        {!serviceAvailable && (
          <div role="alert" className="message message--error">
            {t.errors.unavailable}
          </div>
        )}
        {error && (
          <div
            className="message message--error"
            role="alert"
            ref={alert}
            tabIndex={-1}
          >
            {error}
            {page === "add" && (
              <button className="text-button" onClick={() => begin("review")}>
                {t.add.manualAfter}
              </button>
            )}
          </div>
        )}
        {notice && (
          <div className="message message--success" role="status">
            {notice}
          </div>
        )}
        {page === "home" && (
          <>
            <section className="hero">
              <div className="hero-copy">
                <p className="eyebrow">{t.home.eyebrow}</p>
                <h1 ref={heading} tabIndex={-1}>
                  <span>{t.home.headlineFirst}</span>
                  <span className="headline-glow">{t.home.headlineSecond}</span>
                </h1>
                <p className="hero-description">{t.home.intro}</p>
                <div className="hero-actions">
                  <button
                    className="button button--primary"
                    disabled={busy || !serviceAvailable}
                    onClick={() => (token ? openResults() : begin("add"))}
                  >
                    {token ? t.home.resume : t.cta}
                  </button>
                  <button
                    className="text-button"
                    disabled={busy || !serviceAvailable}
                    onClick={() => begin("review")}
                  >
                    {t.home.manual}
                  </button>
                </div>
                <p className="reassurance">
                  <Lock />
                  {t.home.trust}
                </p>
                <p className="hero-fineprint">{t.home.small}</p>
              </div>
              <div className="hero-visual">
                <span className="visual-label">{t.home.artLabel}</span>
                <Wave />
                <div className="visual-caption">
                  <span className="sound-mark" aria-hidden="true">
                    ✳
                  </span>
                  <p>{t.home.artCaption}</p>
                </div>
              </div>
            </section>
            <section className="how-section" aria-labelledby="how-heading">
              <div>
                <span className="eyebrow">{t.home.howEyebrow}</span>
                <h2 id="how-heading">{t.home.howTitle}</h2>
              </div>
              <ul>
                {t.home.steps.map((step) => (
                  <li key={step.title}>
                    <div>
                      <h3>{step.title}</h3>
                      <p>{step.text}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
        {(page === "add" || page === "review" || page === "profile") && (
          <div className="flow-layout">
            <aside className="flow-aside">
              <p className="flow-brandline">{t.tagline}</p>
              <Wave compact />
              <p className="flow-aside-note">
                <Lock />
                {t.home.trust}
              </p>
            </aside>
            <section className="flow-body">
              <Stepper page={page} />
              {page === "add" && (
                <>
                  {title(t.add.eyebrow, t.add.title, t.add.description)}
                  <section
                    className="upload-card"
                    aria-labelledby="upload-heading"
                  >
                    <div className="upload-icon">
                      <UploadIcon />
                    </div>
                    <h2 id="upload-heading">{t.add.uploadTitle}</h2>
                    <p>{t.add.uploadText}</p>
                    <label className="field language-field">
                      {t.add.language}
                      <select
                        aria-label={t.add.language}
                        value={language}
                        disabled={progress !== null}
                        onChange={(e) => setLanguage(e.target.value)}
                      >
                        {languages.map((l) => (
                          <option key={l[0]} value={l[0]}>
                            {l[1]}
                          </option>
                        ))}
                      </select>
                      <small>{t.add.languageHint}</small>
                    </label>
                    <label
                      className={`button button--primary file-button ${progress !== null ? "disabled" : ""}`}
                    >
                      <span>{t.add.choose}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        disabled={progress !== null}
                        onChange={(e) => {
                          void read(e.target.files);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <small className="upload-formats">{t.add.formats}</small>
                    <p className="upload-privacy">
                      <Lock />
                      {t.add.private}
                    </p>
                  </section>
                  {progress !== null && (
                    <section className="reading-state" aria-live="polite">
                      <div className="reading-heading">
                        <span className="reading-orb" aria-hidden="true" />
                        <h2>{t.add.reading}</h2>
                      </div>
                      <p>{t.add.readingHint}</p>
                      <progress
                        max={1}
                        value={progress}
                        aria-label={t.add.reading}
                      />
                      <button
                        className="button button--quiet"
                        type="button"
                        onClick={() => {
                          abort.current?.abort();
                          setProgress(null);
                          setNotice(t.add.cancelled);
                        }}
                      >
                        {t.add.cancel}
                      </button>
                    </section>
                  )}
                  {raw && (
                    <section className="read-results">
                      <p className="section-label">{t.add.readyLabel}</p>
                      <h2>{t.add.textTitle}</h2>
                      <p>{t.add.textHint}</p>
                      <label className="field">
                        {t.add.textLabel}
                        <textarea
                          dir="auto"
                          rows={7}
                          value={raw}
                          onChange={(e) => {
                            setRaw(e.target.value);
                            setError("");
                          }}
                        />
                      </label>
                      <button
                        className="button button--primary"
                        onClick={apply}
                      >
                        {t.add.apply}
                      </button>
                    </section>
                  )}
                  <div className="manual-card">
                    <div>
                      <h2>{t.add.manualTitle}</h2>
                      <p>{t.add.manualText}</p>
                    </div>
                    <button
                      className="button button--secondary"
                      onClick={() => begin("review")}
                    >
                      {t.add.manual}
                    </button>
                  </div>
                  <button
                    className="text-button back-button"
                    onClick={() => go(token ? "results" : "home")}
                  >
                    {t.nav.back}
                  </button>
                </>
              )}
              {page === "review" && (
                <>
                  {title(
                    t.review.eyebrow,
                    t.review.title,
                    t.review.description,
                  )}
                  <form onSubmit={reviewNext}>
                    <MusicEditor p={p} setP={setP} />
                    <div className="form-actions">
                      <button className="button button--primary" type="submit">
                        {t.review.next}
                      </button>
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => go("add")}
                      >
                        {t.review.addScreenshots}
                      </button>
                    </div>
                  </form>
                  <button
                    className="text-button back-button"
                    onClick={() => go(token ? "results" : "add")}
                  >
                    {token ? t.review.backToMatches : t.nav.back}
                  </button>
                </>
              )}
              {page === "profile" && (
                <>
                  {title(
                    t.profile.eyebrow,
                    t.profile.title,
                    t.profile.description,
                  )}
                  <form onSubmit={save}>
                    <ProfileEditor
                      p={p}
                      setP={setP}
                      editing={editing}
                      onPrivacy={() => go("privacy")}
                    />
                    <div className="form-actions">
                      <button
                        className="button button--primary"
                        disabled={busy || !serviceAvailable}
                        type="submit"
                      >
                        {busy
                          ? t.profile.saving
                          : editing
                            ? t.profile.saveEdit
                            : t.profile.save}
                      </button>
                      <button
                        className="text-button"
                        type="button"
                        disabled={busy}
                        onClick={() => go("review")}
                      >
                        {t.profile.back}
                      </button>
                    </div>
                  </form>
                </>
              )}
            </section>
          </div>
        )}
        {page === "results" && token && (
          <section className="results-page">
            {title(
              t.results.eyebrow,
              t.results.title,
              current.participating
                ? t.results.description
                : t.results.pausedText,
            )}
            {(!matchesReady || !results.length || !current.participating) &&
              returnCard}
            {current.participating && (
              <>
                <div className="results-toolbar">
                  <label className="field">
                    {t.results.filter}
                    <select
                      value={scope}
                      disabled={busy}
                      onChange={(e) => {
                        const next = e.target.value as Scope;
                        setScope(next);
                        void refresh(next);
                      }}
                    >
                      <option value="global">{t.results.global}</option>
                      <option value="country" disabled={!current.country}>
                        {t.results.country}
                      </option>
                      <option value="region" disabled={!current.region}>
                        {t.results.region}
                      </option>
                      <option value="city" disabled={!current.city}>
                        {t.results.city}
                      </option>
                    </select>
                  </label>
                  <button
                    className="button button--quiet"
                    disabled={busy || !token}
                    onClick={() => refresh()}
                  >
                    {busy ? t.results.refreshing : t.results.refresh}
                  </button>
                  <p>{t.results.filterHint}</p>
                </div>
                <label className="check contact-preference">
                  <input
                    type="checkbox"
                    checked={prioritizeContact}
                    disabled={busy}
                    onChange={(event) => {
                      const next = event.target.checked;
                      setPrioritizeContact(next);
                      void refresh(scope, next);
                    }}
                  />
                  <span>
                    {t.results.prioritizeContact}
                    <small>{t.results.prioritizeContactHint}</small>
                  </span>
                </label>
                {busy ? (
                  <div className="matching-state" role="status">
                    <Wave compact />
                    <p>{t.results.refreshing}</p>
                  </div>
                ) : !matchesReady ? (
                  <div className="empty-state">
                    <h2>{t.results.loadErrorTitle}</h2>
                    <p>{t.errors.unavailable}</p>
                    <button
                      className="button button--secondary"
                      disabled={!token}
                      onClick={() => refresh()}
                    >
                      {t.results.refresh}
                    </button>
                  </div>
                ) : results.length ? (
                  <div className="matches-grid">
                    {results.map((match, i) => (
                      <React.Fragment key={match.id}>
                        <MatchCard
                          match={match}
                          lead={i === 0}
                          prioritizeContact={prioritizeContact}
                        />
                        {i === 0 && returnCard}
                      </React.Fragment>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">
                    <Wave compact />
                    <span className="empty-symbol" aria-hidden="true">
                      ✳
                    </span>
                    <h2>{t.results.emptyTitle}</h2>
                    <p>
                      {scope === "global"
                        ? t.results.emptyText
                        : t.results.localEmpty}
                    </p>
                    <p className="share-prompt">{t.results.sharePrompt}</p>
                    <div className="empty-actions">
                      <button className="button" onClick={share}>
                        {t.results.share}
                      </button>
                      {scope !== "global" && (
                        <button
                          className="button button--secondary"
                          onClick={() => {
                            setScope("global");
                            void refresh("global");
                          }}
                        >
                          {t.results.goGlobal}
                        </button>
                      )}
                    </div>
                    {showShareUrl && (
                      <label className="share-url">
                        {t.results.shareManual}
                        <input
                          readOnly
                          value={publicShareUrl}
                          onFocus={(event) => event.currentTarget.select()}
                        />
                      </label>
                    )}
                  </div>
                )}
              </>
            )}
            {!current.participating && (
              <div className="empty-state paused-state">
                <span className="empty-symbol" aria-hidden="true">
                  Ⅱ
                </span>
                <h2>{t.results.pausedTitle}</h2>
                <p>{t.results.pausedText}</p>
                <button
                  className="button button--secondary"
                  onClick={() => begin("review")}
                >
                  {t.results.rejoin}
                </button>
              </div>
            )}
            <section className="management-card">
              <div className="management-heading">
                <p className="eyebrow">{t.manage.eyebrow}</p>
                <h2>{t.manage.title}</h2>
                <p>{t.manage.hint}</p>
              </div>
              <div className="management-controls">
                <button
                  className="button button--secondary"
                  disabled={busy || !token}
                  onClick={() => begin("review")}
                >
                  {t.results.edit}
                </button>
                <div className="sharing-control">
                  <span>
                    {current.shareContact || current.shareEmail
                      ? t.manage.sharingOn
                      : t.manage.sharingOff}
                  </span>
                  <button
                    className="text-button"
                    disabled={
                      busy ||
                      !(current.shareContact || current.shareEmail) ||
                      !token
                    }
                    onClick={() =>
                      run(async () => {
                        const r = await request("revoke-contact", token);
                        setP(editable(r.profile!));
                        setSavedProfile(r.profile!);
                        setNotice(t.manage.revoked);
                      })
                    }
                  >
                    {t.manage.revoke}
                  </button>
                </div>
                <div className="destructive-actions">
                  <button
                    className="button button--quiet"
                    disabled={busy || !current.participating || !token}
                    onClick={() =>
                      run(async () => {
                        const r = await request("withdraw", token);
                        setP(editable(r.profile!));
                        setSavedProfile(r.profile!);
                        setResults([]);
                        setNotice(t.manage.withdrawn);
                      })
                    }
                  >
                    {t.manage.withdraw}
                  </button>
                  <button
                    className="button button--danger"
                    disabled={busy || !token}
                    onClick={() => {
                      setError("");
                      setConfirmDelete(true);
                    }}
                  >
                    {t.manage.delete}
                  </button>
                </div>
              </div>
            </section>
          </section>
        )}
        {page === "results" && !token && (
          <section className="information-page">
            {title(
              t.return.eyebrow,
              t.return.title,
              busy ? t.return.loading : t.errors.privateLink,
            )}
            <button
              className="button button--secondary"
              onClick={() => go("home")}
            >
              {t.return.backHome}
            </button>
          </section>
        )}
        {(page === "privacy" || page === "about") && (
          <article className="information-page">
            {title(
              page === "privacy" ? t.privacy.eyebrow : t.about.eyebrow,
              page === "privacy" ? t.privacy.title : t.about.title,
              page === "privacy" ? t.privacy.intro : t.about.intro,
            )}
            <div className="information-sections">
              {(page === "privacy" ? t.privacy.sections : t.about.sections).map(
                (section) => (
                  <section key={section.title}>
                    <h2>{section.title}</h2>
                    <p>{section.text}</p>
                  </section>
                ),
              )}
              <section className="operator-card">
                <h2>
                  {page === "privacy"
                    ? t.privacy.contactTitle
                    : t.about.operatorTitle}
                </h2>
                <p>
                  {page === "privacy"
                    ? t.privacy.contactText
                    : t.about.operatorText}
                </p>
                <a
                  className="button button--secondary"
                  href={contact}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {page === "privacy"
                    ? t.privacy.contactLink
                    : t.about.operatorLink}
                </a>
              </section>
            </div>
            <button
              className="text-button back-button"
              onClick={() => go(infoBack)}
            >
              {t.nav.back}
            </button>
          </article>
        )}
      </main>
      <footer className="site-footer">
        <div>
          <a
            className="wordmark footer-wordmark"
            href="/"
            onClick={(e) => {
              e.preventDefault();
              go("home");
            }}
          >
            <Mark />
            {t.brand}
          </a>
          <p>{t.footer.independent}</p>
        </div>
        <div className="footer-links">
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              go("privacy");
            }}
          >
            {t.nav.privacy}
          </a>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              go("about");
            }}
          >
            {t.nav.about}
          </a>
          <a href={contact} rel="noopener noreferrer" target="_blank">
            {t.nav.contact}
          </a>
        </div>
        <a
          className="operator-credit"
          href="https://joshswebsolutions.com/"
          rel="noopener noreferrer"
          target="_blank"
        >
          {t.footer.operator}
        </a>
      </footer>
      <dialog
        ref={dialog}
        className="delete-dialog"
        aria-labelledby="delete-heading"
        aria-describedby="delete-description"
        onCancel={() => setConfirmDelete(false)}
        onClose={() => setConfirmDelete(false)}
      >
        <span className="dialog-symbol" aria-hidden="true">
          ×
        </span>
        <h2 id="delete-heading">{t.manage.deleteTitle}</h2>
        <p id="delete-description">{t.manage.deleteText}</p>
        {error && (
          <p role="alert" className="message message--error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            className="button button--secondary"
            autoFocus
            disabled={busy}
            onClick={() => setConfirmDelete(false)}
          >
            {t.nav.cancel}
          </button>
          <button
            className="button button--danger"
            disabled={busy}
            onClick={remove}
          >
            {busy ? t.manage.deleting : t.manage.confirmDelete}
          </button>
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
