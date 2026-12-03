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
import { demo, request, savedToken, remember, forget, resetDemo } from "./api";
import { defaultLanguage, languages, extract, recognize } from "./ocr";
import t from "./locales/en.json";
import ui from "./locales/ui.en.json";
import "./style.css";
import { countries, countryByName } from "../shared/location";
function App() {
  const [applyMessage, setApplyMessage] = useState("");
  const [infoBack, setInfoBack] = useState("home");
  const [page, setPage] = useState("home"),
    [p, setP] = useState<Profile>(emptyProfile),
    [token, setToken] = useState(""),
    [editing, setEditing] = useState(false),
    [results, setResults] = useState<Match[]>([]),
    [scope, setScope] = useState<Scope>("global"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(""),
    [language, setLanguage] = useState(defaultLanguage),
    [raw, setRaw] = useState(""),
    [progress, setProgress] = useState<number | null>(null),
    [confirmDelete, setConfirmDelete] = useState(false);
  const abort = useRef<AbortController | null>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const navigate = (next: string) => {
    if (
      (next === "privacy" || next === "about") &&
      page !== "privacy" &&
      page !== "about"
    )
      setInfoBack(page);
    setError("");
    setNotice("");
    setPage(next);
  };
  useEffect(() => {
    heading.current?.focus();
    window.scrollTo(0, 0);
  }, [page]);
  useEffect(() => {
    const raw = savedToken();
    if (raw) {
      setBusy(true);
      request("read", raw)
        .then((r) => {
          setToken(raw);
          setP(r.profile!);
          setPage("results");
          return request("matches", raw);
        })
        .then((r) => setResults(r.matches || []))
        .catch((e) => {
          setError(e.message);
          setPage("home");
        })
        .finally(() => setBusy(false));
    }
    return () => abort.current?.abort();
  }, []);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : ui.text001);
    } finally {
      setBusy(false);
    }
  }
  const update = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setP((old) => ({ ...old, [key]: value }));
  async function refresh(next = scope) {
    setResults([]);
    await run(async () => {
      const r = await request("matches", token, undefined, next);
      setResults(r.matches || []);
    });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      const checked = validate(p);
      const r = await request(editing ? "update" : "create", token, checked);
      const next = r.token || token;
      if (r.token) {
        remember(next);
        setToken(next);
      }
      setP(r.profile!);
      setScope("global");
      setResults([]);
      setEditing(false);
      navigate("results");
      setResults((await request("matches", next)).matches || []);
    });
  }
  async function read(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    const list = Array.from(files);
    if (
      list.length > 4 ||
      list.some(
        (f) =>
          f.size > 12 * 1024 * 1024 ||
          !["image/png", "image/jpeg", "image/webp"].includes(f.type),
      )
    ) {
      setError(ui.text002);
      return;
    }
    setProgress(0);
    abort.current = new AbortController();
    try {
      const text = await recognize(
        list,
        language,
        setProgress,
        abort.current.signal,
      );
      setRaw(text);
      setNotice(ui.text003);
    } catch (e) {
      setError(
        abort.current.signal.aborted
          ? ui.text004
          : `${ui.ocrFailure} ${e instanceof Error ? e.message : ""}`,
      );
    } finally {
      setProgress(null);
    }
  }
  function apply() {
    const fields = extract(raw);
    const count =
      fields.artists.length +
      fields.songs.length +
      fields.genres.length +
      Number(fields.minutes !== null);
    if (!count) {
      setApplyMessage(ui.noSuggestions);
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
    setApplyMessage(
      ui.appliedSuggestions
        .replace("{artists}", String(fields.artists.length))
        .replace("{songs}", String(fields.songs.length))
        .replace("{genres}", String(fields.genres.length))
        .replace("{minutes}", String(Number(fields.minutes !== null))),
    );
  }
  const textInput = (
    label: string,
    key: "name" | "city" | "instagram",
    max: number,
  ) => (
    <label>
      {label}
      <input
        dir="auto"
        maxLength={max}
        value={p[key]}
        onChange={(e) => update(key, e.target.value)}
        required={key === "name"}
        disabled={
          key === "city" &&
          !countryByName(p.country)?.regions.includes(p.region)
        }
        aria-describedby={key === "city" ? "location-help" : undefined}
        autoComplete={key === "name" ? "nickname" : "off"}
      />
    </label>
  );
  return (
    <>
      <header>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate("home");
          }}
          aria-label={ui.text006}
        >
          <span className="brand-icon">
            {ui.text007}
            <span>{ui.text008}</span>
          </span>
          {t.brand}
          <span className="year">{ui.text009}</span>
        </a>
        <nav>
          <button onClick={() => navigate("about")}>{ui.text010}</button>
          {token && (
            <button onClick={() => navigate("results")}>{ui.text011}</button>
          )}
        </nav>
      </header>
      <div className="mode">
        {demo ? t.demo : t.live}
        {demo && <button onClick={resetDemo}>{ui.text012}</button>}
      </div>
      <main>
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="notice">
            {notice}
          </div>
        )}
        {page === "home" && (
          <>
            <section className="hero">
              <div>
                <p className="eyebrow">{ui.text013}</p>
                <h1 ref={heading} tabIndex={-1}>
                  {t.tagline.split(". ")[0]}
                  {ui.text014}
                  <br />
                  <em>
                    {ui.text015}
                    <br />
                    {ui.text016}
                  </em>
                </h1>
                <p className="lede">{t.lede}</p>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => {
                    setEditing(Boolean(token));
                    if (!token) setP(emptyProfile());
                    navigate("review");
                  }}
                >
                  {t.cta}
                </button>
                <p className="small">{ui.text017}</p>
              </div>
              <div className="record-art" aria-label={ui.text018} role="img">
                <div className="orbit orbit-one">
                  <span>{ui.text019}</span>
                  <b>{ui.text020}</b>
                </div>
                <div className="orbit orbit-two">
                  <span>{ui.text021}</span>
                  <b>{ui.text022}</b>
                </div>
                <div className="sticker">
                  {ui.text023}
                  <br />
                  {ui.text024}
                </div>
              </div>
            </section>
            <section className="how">
              <div>
                <span>{ui.text025}</span>
                <h2>{ui.text026}</h2>
                <p>{ui.text027}</p>
              </div>
              <div>
                <span>{ui.text028}</span>
                <h2>{ui.text029}</h2>
                <p>{ui.text030}</p>
              </div>
              <div>
                <span>{ui.text031}</span>
                <h2>{ui.text032}</h2>
                <p>{ui.text033}</p>
              </div>
            </section>
            {demo && <aside className="panel">{ui.text034}</aside>}
          </>
        )}
        {page === "review" && (
          <section className="form-wrap">
            <p className="eyebrow">{editing ? ui.text035 : ui.text036}</p>
            <h1 ref={heading} tabIndex={-1}>
              {t.review}
            </h1>
            <p>{t.reviewNote}</p>
            <details className="panel">
              <summary>
                {t.upload} <span className="small">{ui.text037}</span>
              </summary>
              <p>{t.ocrNote}</p>
              <label>
                {ui.text038}
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  {languages.map((l) => (
                    <option key={l[0]} value={l[0]}>
                      {l[1]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="small">{ui.text039}</p>
              <label className="upload">
                {ui.text040}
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
              {progress !== null && (
                <div role="status">
                  {t.reading} {Math.round(progress * 100)}
                  {ui.text041}
                  <progress value={progress} max={1} />
                  <button type="button" onClick={() => abort.current?.abort()}>
                    {t.cancel}
                  </button>
                </div>
              )}
              {raw && (
                <>
                  <label>
                    {t.recognized}
                    <textarea
                      dir="auto"
                      rows={8}
                      value={raw}
                      onChange={(e) => {
                        setRaw(e.target.value);
                        setApplyMessage("");
                      }}
                    />
                  </label>
                  <button type="button" onClick={apply}>
                    {ui.text042}
                  </button>
                  {applyMessage && (
                    <p role="status" className="notice">
                      {applyMessage}
                    </p>
                  )}
                </>
              )}
            </details>
            <p className="small">
              {t.manual}
              {ui.text043}
            </p>
            <form onSubmit={save}>
              <fieldset>
                <legend>{ui.text044}</legend>
                <h2>
                  {ui.text045}
                  <span className="small">{ui.text046}</span>
                </h2>
                {p.artists.map((artist, i) => (
                  <label className="rank-row" key={i}>
                    <span>{i + 1}</span>
                    <span className="sr-only">
                      {ui.text047}
                      {i + 1}
                    </span>
                    <input
                      aria-label={`${ui.artistRank} ${i + 1}`}
                      dir="auto"
                      required
                      maxLength={120}
                      value={artist}
                      onChange={(e) =>
                        update(
                          "artists",
                          p.artists.map((a, j) =>
                            i === j ? e.target.value : a,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      disabled={!i}
                      aria-label={ui.moveArtist.replace(
                        "{rank}",
                        String(i + 1),
                      )}
                      onClick={() => {
                        const a = [...p.artists];
                        [a[i - 1], a[i]] = [a[i], a[i - 1]];
                        update("artists", a);
                      }}
                    >
                      {ui.text048}
                    </button>
                  </label>
                ))}
                <details>
                  <summary>
                    {ui.text049}
                    <span className="small">{ui.text050}</span>
                  </summary>
                  {p.songs.map((song, i) => (
                    <div className="song-row" key={i}>
                      <span>{i + 1}</span>
                      <label>
                        {ui.text051}
                        <input
                          dir="auto"
                          maxLength={160}
                          value={song.title}
                          onChange={(e) =>
                            update(
                              "songs",
                              p.songs.map((s, j) =>
                                j === i ? { ...s, title: e.target.value } : s,
                              ),
                            )
                          }
                        />
                      </label>
                      <label>
                        {ui.text052}
                        <input
                          dir="auto"
                          maxLength={120}
                          value={song.artist}
                          onChange={(e) =>
                            update(
                              "songs",
                              p.songs.map((s, j) =>
                                j === i ? { ...s, artist: e.target.value } : s,
                              ),
                            )
                          }
                        />
                      </label>
                    </div>
                  ))}
                  <label>
                    {ui.text053}
                    <textarea
                      dir="auto"
                      rows={5}
                      value={p.genres.join("\n")}
                      onChange={(e) =>
                        update("genres", e.target.value.split("\n"))
                      }
                      onBlur={() =>
                        update(
                          "genres",
                          p.genres.filter((g) => g.trim()),
                        )
                      }
                    />
                  </label>
                  <label>
                    {ui.text054}
                    <input
                      inputMode="numeric"
                      value={p.minutes ?? ""}
                      onChange={(e) =>
                        update(
                          "minutes",
                          e.target.value === ""
                            ? null
                            : Number(digits(e.target.value)),
                        )
                      }
                    />
                  </label>
                </details>
              </fieldset>
              <fieldset>
                <legend>{ui.text055}</legend>
                {textInput(ui.text056, "name", 60)}
                <div className="columns">
                  <label>
                    {ui.text057}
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
                      aria-describedby="location-help"
                    >
                      <option value="">{ui.chooseCountry}</option>
                      {p.country && !countryByName(p.country) && (
                        <option value={p.country} disabled>
                          {ui.previousLocation.replace("{value}", p.country)}
                        </option>
                      )}
                      {countries.map((country) => (
                        <option key={country.name} value={country.name}>
                          {country.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {ui.text058}
                    <select
                      value={p.region}
                      disabled={!countryByName(p.country)}
                      onChange={(e) =>
                        setP((old) => ({
                          ...old,
                          region: e.target.value,
                          city: "",
                        }))
                      }
                      aria-describedby="location-help"
                    >
                      <option value="">{ui.chooseRegion}</option>
                      {p.region &&
                        !countryByName(p.country)?.regions.includes(
                          p.region,
                        ) && (
                          <option value={p.region} disabled>
                            {ui.previousLocation.replace("{value}", p.region)}
                          </option>
                        )}
                      {(countryByName(p.country)?.regions || []).map(
                        (region) => (
                          <option key={region} value={region}>
                            {region}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  {textInput(ui.text059, "city", 80)}
                </div>
                <p className="small" id="location-help">
                  {ui.text060}
                </p>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={p.showLocation}
                    onChange={(e) => update("showLocation", e.target.checked)}
                  />
                  {ui.text061}
                </label>
                {textInput(ui.text062, "instagram", 31)}
                <label className="check">
                  <input
                    type="checkbox"
                    checked={p.shareContact}
                    onChange={(e) => update("shareContact", e.target.checked)}
                  />
                  {ui.text063}
                </label>
              </fieldset>
              <fieldset>
                <legend>{ui.text064}</legend>
                <label className="check">
                  <input
                    type="checkbox"
                    required
                    checked={p.adult}
                    onChange={(e) => update("adult", e.target.checked)}
                  />
                  {ui.text065}
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    required={!editing}
                    checked={p.participating}
                    onChange={(e) => update("participating", e.target.checked)}
                  />
                  {ui.text066}
                </label>
                <p className="small">
                  {ui.text067}
                  <button
                    type="button"
                    className="inline"
                    onClick={() => navigate("privacy")}
                  >
                    {ui.text068}
                  </button>
                  {ui.text069}
                </p>
              </fieldset>
              <div className="actions">
                <button className="primary" disabled={busy}>
                  {busy ? ui.saving : demo ? ui.text070 : t.save}
                </button>
                <button
                  type="button"
                  onClick={() => navigate(token ? "results" : "home")}
                >
                  {t.cancel}
                </button>
              </div>
            </form>
          </section>
        )}
        {page === "results" && (
          <section>
            <p className="eyebrow">{ui.text071}</p>
            <h1 ref={heading} tabIndex={-1}>
              {t.matches}
            </h1>
            <p>{p.participating ? ui.text072 : ui.text073}</p>
            <aside className="return panel">
              <h2>{t.returnTitle}</h2>
              <p>{t.returnNote}</p>
              <div className="actions">
                <button
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(
                        `${location.origin}${location.pathname}#manage=${token}`,
                      );
                      setNotice(ui.text074);
                    })
                  }
                >
                  {t.copy}
                </button>
                <button
                  onClick={() => {
                    const blob = new Blob(
                        [
                          `${location.origin}${location.pathname}#manage=${token}`,
                        ],
                        { type: "text/plain" },
                      ),
                      url = URL.createObjectURL(blob),
                      a = document.createElement("a");
                    a.href = url;
                    a.download = "wrapmatch-private-link.txt";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                >
                  {t.download}
                </button>
              </div>
            </aside>
            <div className="toolbar">
              <label>
                {ui.text075}
                <select
                  value={scope}
                  disabled={busy}
                  onChange={(e) => {
                    const next = e.target.value as Scope;
                    setScope(next);
                    void refresh(next);
                  }}
                >
                  <option value="global">{ui.text076}</option>
                  <option value="country" disabled={!p.country}>
                    {ui.text077}
                  </option>
                  <option value="region" disabled={!p.region}>
                    {ui.text078}
                  </option>
                  <option value="city" disabled={!p.city}>
                    {ui.text079}
                  </option>
                </select>
              </label>
              <button disabled={busy} onClick={() => refresh()}>
                {busy ? ui.text080 : t.refresh}
              </button>
              <button
                disabled={busy}
                onClick={() => {
                  setEditing(true);
                  navigate("review");
                }}
              >
                {t.edit}
              </button>
            </div>
            {busy ? (
              <p role="status">{ui.text081}</p>
            ) : results.length ? (
              <div className="match-grid">
                {results.map((m, i) => (
                  <article className="match panel" key={m.id}>
                    <div className="match-top">
                      <span className="avatar" aria-hidden="true">
                        {m.name.slice(0, 1)}
                      </span>
                      <span>
                        {demo ? ui.text082 : `${ui.matchLabel} ${i + 1}`}
                      </span>
                    </div>
                    <h2 dir="auto">{m.name}</h2>
                    {m.location && (
                      <p dir="auto" className="small">
                        {m.location}
                      </p>
                    )}
                    <h3>
                      {ui.text083}
                      {m.evidence.artists.length}
                      {ui.text084}
                    </h3>
                    <ul>
                      {m.evidence.artists.map((a) => (
                        <li key={a.name}>
                          <span dir="auto">{a.name}</span>
                          <small>
                            {ui.text085}
                            {a.a}
                            {ui.text086}
                            {a.b}
                          </small>
                          {a.a === 1 && a.b === 1 && (
                            <strong>{ui.text087}</strong>
                          )}
                        </li>
                      ))}
                    </ul>
                    {m.evidence.songs.length > 0 && (
                      <p>
                        {m.evidence.songs.length}
                        {ui.text088}
                        {m.evidence.songs.length === 1 ? "" : ui.pluralSuffix}
                        {ui.text089}
                        {m.evidence.songs.map((s) => s.title).join(", ")}
                        {ui.text090}
                      </p>
                    )}
                    {m.evidence.genres.length > 0 && (
                      <p>
                        {ui.text091}
                        {m.evidence.genres.join(", ")}
                      </p>
                    )}
                    <p className="small">
                      {ui.text092}
                      {m.evidence.coverage.songs}
                      {ui.text093}
                      {m.evidence.coverage.genres}
                      {ui.text094}
                    </p>
                    {m.instagram && (
                      <a
                        className="contact"
                        href={`https://www.instagram.com/${encodeURIComponent(m.instagram)}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {ui.text095}
                        {m.instagram}
                      </a>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty panel">
                <span aria-hidden="true">{ui.text096}</span>
                <h2>{t.empty}</h2>
                <p>{scope === "global" ? t.emptyNote : ui.text097}</p>
                {scope !== "global" && (
                  <button
                    onClick={() => {
                      setScope("global");
                      void refresh("global");
                    }}
                  >
                    {ui.text098}
                  </button>
                )}
              </div>
            )}
            <div className="manage panel">
              <h2>{ui.text099}</h2>
              <div className="actions">
                <button
                  disabled={busy || !p.shareContact}
                  onClick={() =>
                    run(async () => {
                      setResults([]);
                      const r = await request("revoke-contact", token);
                      setP(r.profile!);
                      setNotice(ui.text100);
                    })
                  }
                >
                  {ui.text101}
                </button>
                <button
                  disabled={busy || !p.participating}
                  onClick={() =>
                    run(async () => {
                      setResults([]);
                      const r = await request("withdraw", token);
                      setP(r.profile!);
                      setNotice(ui.text102);
                    })
                  }
                >
                  {t.withdraw}
                </button>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => setConfirmDelete(true)}
                >
                  {t.delete}
                </button>
              </div>
              {confirmDelete && (
                <div role="alert">
                  <p>{ui.text103}</p>
                  <button
                    className="danger"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await request("delete", token);
                        forget();
                        setToken("");
                        setP(emptyProfile());
                        setResults([]);
                        setConfirmDelete(false);
                        navigate("home");
                        setNotice(ui.text104);
                      })
                    }
                  >
                    {ui.text105}
                  </button>
                  <button onClick={() => setConfirmDelete(false)}>
                    {t.cancel}
                  </button>
                </div>
              )}
            </div>
          </section>
        )}
        {(page === "privacy" || page === "about") && (
          <article className="prose">
            <h1 ref={heading} tabIndex={-1}>
              {page === "privacy" ? t.privacy : t.about}
            </h1>
            {page === "privacy" ? (
              <>
                <p>{ui.text106}</p>
                <p>{ui.text107}</p>
                <p>{demo ? ui.text108 : ui.text109}</p>
                <p>{ui.text110}</p>
                <p>{ui.text111}</p>
                <p>{ui.text112}</p>
                <p className="alert">{ui.text113}</p>
              </>
            ) : (
              <>
                <p>{t.tagline}</p>
                <p>{ui.text114}</p>
                <h2>{ui.text115}</h2>
                <p>{ui.text116}</p>
                <p>{ui.text117}</p>
                <p>{ui.text118}</p>
                <p>{ui.text119}</p>
                <p className="alert">{ui.text120}</p>
              </>
            )}
            <button onClick={() => navigate(infoBack)}>{t.back}</button>
          </article>
        )}
      </main>
      <footer>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate("home");
          }}
        >
          {t.brand}
        </a>
        <p>{t.footer}</p>
        <div>
          <button onClick={() => navigate("privacy")}>{t.privacy}</button>
          <button onClick={() => navigate("about")}>{t.about}</button>
        </div>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
