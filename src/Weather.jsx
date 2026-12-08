import React, { useRef, useState, useEffect } from "react";
const cities = {
  Kyiv: [50.45, 30.52],
  London: [51.51, -0.13],
  Berlin: [52.52, 13.41],
  Tokyo: [35.68, 139.69],
};
export default function Weather({ onInteract }) {
  const [city, setCity] = useState("Kyiv"),
    [days, setDays] = useState([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false);
  const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);
  async function load(coords) {
    if (active.current) return;
    onInteract?.();
    const controller = new AbortController();
    active.current = controller;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const [lat, lon] = coords || cities[city];
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=temperature_2m_max,weather_code&timezone=auto&forecast_days=5`,
        { signal: controller.signal },
      );
      if (!res.ok) throw Error("Weather service is unavailable.");
      const data = await res.json();
      if (
        !Array.isArray(data.daily?.time) ||
        !Array.isArray(data.daily?.temperature_2m_max) ||
        data.daily.time.length !== 5 ||
        data.daily.temperature_2m_max.length !== 5 ||
        !data.daily.temperature_2m_max.every(Number.isFinite) ||
        !data.daily.time.every(
          (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d),
        )
      )
        throw Error("Unexpected weather response.");
      setDays(
        data.daily.time.map((date, i) => ({
          date,
          temp: data.daily.temperature_2m_max[i],
          code: data.daily.weather_code?.[i],
        })),
      );
    } catch (e) {
      setError(
        e.name === "AbortError"
          ? "The request timed out. Please try again."
          : "Could not load the forecast. Please try again.",
      );
    } finally {
      clearTimeout(timer);
      active.current = null;
      setLoading(false);
    }
  }
  return (
    <section className="weather" aria-busy={loading}>
      <div className="section-title">
        <h2>A little fresh air</h2>
        <span>☀</span>
      </div>
      <p>Find a good day for an outdoor mission.</p>
      <div className="weather-controls">
        <label className="sr-only" htmlFor="city">
          Forecast city
        </label>
        <select
          id="city"
          value={city}
          disabled={loading}
          onChange={(e) => {
            onInteract?.();
            setCity(e.target.value);
            setDays([]);
          }}
        >
          {Object.keys(cities).map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <button disabled={loading} onClick={() => load()}>
          {loading ? "Loading…" : "Forecast ↗"}
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="forecast">
        {days.map((d) => (
          <div key={d.date}>
            <small>
              {new Date(d.date + "T12:00:00").toLocaleDateString("en", {
                weekday: "short",
              })}
            </small>
            <span>{d.code < 3 ? "☀" : "☁"}</span>
            <b>{Math.round(d.temp)}°</b>
          </div>
        ))}
      </div>
    </section>
  );
}
