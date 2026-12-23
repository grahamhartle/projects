(function () {
  "use strict";

  const core = window.WeatherCore;
  if (!core) {
    return;
  }

  const {
    displayTemperature,
    displayWindSpeed,
    displayPrecipitation,
    weatherInfo,
    themeName,
    windDirection: describeWind,
    parseGeocodeResults,
    placeSubtitle,
    placeRegion: describePlaceRegion,
    buildGeocodeUrl,
    buildForecastUrl,
    normalizeForecast,
    upcomingToday,
    hourLabel,
    clockLabel,
    dateHeading,
    weekdayLabel,
    shortDateLabel,
  } = core;

  const STORAGE_KEY = "weatherglass:v1";
  const DEFAULT_TITLE = "Weatherglass — weather for anywhere";
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SEARCH_DELAY = 300;

  const els = {
    main: document.getElementById("main"),
    searchForm: document.getElementById("search-form"),
    input: document.getElementById("location-input"),
    searchError: document.getElementById("search-error"),
    suggestions: document.getElementById("suggestions"),
    unitButtons: Array.from(document.querySelectorAll(".unit-button")),
    exampleButtons: Array.from(document.querySelectorAll(".example-button")),
    views: {
      welcome: document.getElementById("welcome-view"),
      loading: document.getElementById("loading-view"),
      error: document.getElementById("error-view"),
      weather: document.getElementById("weather-view"),
    },
    loadingMessage: document.getElementById("loading-message"),
    errorMessage: document.getElementById("error-message"),
    retryButton: document.getElementById("retry-button"),
    placeName: document.getElementById("place-name"),
    placeRegion: document.getElementById("place-region"),
    currentDate: document.getElementById("current-date"),
    currentTime: document.getElementById("current-time"),
    heroIconUse: document.getElementById("current-icon-use"),
    currentTemp: document.getElementById("current-temp"),
    tempAccessible: document.getElementById("temp-accessible"),
    currentCondition: document.getElementById("current-condition"),
    feelsLike: document.getElementById("feels-like"),
    windValue: document.getElementById("wind-value"),
    windDirection: document.getElementById("wind-direction"),
    humidityValue: document.getElementById("humidity-value"),
    precipitationValue: document.getElementById("precipitation-value"),
    todayRange: document.getElementById("today-range"),
    hourlyList: document.getElementById("hourly-list"),
    dailyList: document.getElementById("daily-list"),
    dailyTitle: document.getElementById("daily-title"),
    updatedAt: document.getElementById("updated-at"),
    statusRegion: document.getElementById("status-region"),
  };

  const state = {
    unit: "c",
    place: null,
    forecast: null,
    suggestions: [],
    activeIndex: -1,
    debounceTimer: null,
    geocodeRequest: null,
    geocodeFromSubmit: false,
    geocodeSeq: 0,
    forecastRequest: null,
    forecastSeq: 0,
  };

  let announceTimer = null;

  /* Storage */

  function cleanText(value, maxLength) {
    if (typeof value !== "string") {
      return "";
    }
    return value.trim().slice(0, maxLength);
  }

  function sanitizePlace(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }

    const name = cleanText(raw.name, 120);
    const latitude = raw.latitude;
    const longitude = raw.longitude;

    if (
      !name ||
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return null;
    }

    return {
      id: Number.isFinite(raw.id) ? raw.id : null,
      name,
      latitude,
      longitude,
      country: cleanText(raw.country, 100),
      admin1: cleanText(raw.admin1, 100),
      timezone: cleanText(raw.timezone, 80),
    };
  }

  function readSavedState() {
    const fallback = { unit: "c", place: null };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return fallback;
      }
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object") {
        return fallback;
      }
      return {
        unit: data.unit === "f" ? "f" : "c",
        place: sanitizePlace(data.place),
      };
    } catch (error) {
      return fallback;
    }
  }

  function writeSavedState() {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ unit: state.unit, place: state.place })
      );
    } catch (error) {
      // Storage can be unavailable in private modes or full. The app still works.
    }
  }

  /* Shared UI helpers */

  function setView(view) {
    Object.keys(els.views).forEach((name) => {
      els.views[name].hidden = name !== view;
    });
    document.body.dataset.view = view;
  }

  function announce(message) {
    window.clearTimeout(announceTimer);
    els.statusRegion.textContent = "";
    announceTimer = window.setTimeout(() => {
      els.statusRegion.textContent = message;
    }, 40);
  }

  function setSearchError(message) {
    els.searchError.textContent = message || "";
    els.searchError.hidden = !message;
  }

  function unitName() {
    return state.unit === "f" ? "Fahrenheit" : "Celsius";
  }

  function accessibleTemperature(value, prefix) {
    const reading = displayTemperature(value, state.unit).replace("°", "");
    return `${prefix || ""}${reading} degrees ${unitName()}`;
  }

  function updateUnitUI() {
    els.unitButtons.forEach((button) => {
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.unit === state.unit)
      );
    });
  }

  function chooseUnit(unit) {
    const next = unit === "f" ? "f" : "c";
    if (next === state.unit) {
      return;
    }

    state.unit = next;
    updateUnitUI();
    writeSavedState();

    if (state.forecast && state.place) {
      const hourlyScroll = els.hourlyList.scrollLeft;
      renderWeather(state.place, state.forecast);
      els.hourlyList.scrollLeft = hourlyScroll;
    }
    announce(`Units changed to degrees ${unitName()}.`);
  }

  function setIcon(useElement, name) {
    useElement.setAttribute("href", `#icon-${name}`);
  }

  function createIcon(name, className) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", className);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", `#icon-${name}`);
    svg.append(use);
    return svg;
  }

  async function fetchJson(url, signal) {
    const response = await fetch(url, {
      signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    return response.json();
  }

  /* Place search and suggestions */

  function hideSuggestions() {
    els.suggestions.hidden = true;
    els.suggestions.textContent = "";
    els.input.setAttribute("aria-expanded", "false");
    els.input.removeAttribute("aria-activedescendant");
    state.suggestions = [];
    state.activeIndex = -1;
  }

  function setActiveSuggestion(index) {
    const length = state.suggestions.length;
    if (length === 0) {
      return;
    }

    const next = ((index % length) + length) % length;
    state.activeIndex = next;

    const options = els.suggestions.querySelectorAll(".suggestion");
    options.forEach((option, optionIndex) => {
      const isActive = optionIndex === next;
      option.classList.toggle("is-active", isActive);
      option.setAttribute("aria-selected", String(isActive));
      if (isActive) {
        els.input.setAttribute("aria-activedescendant", option.id);
        option.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
  }

  function renderSuggestions(places) {
    els.suggestions.textContent = "";

    const fragment = document.createDocumentFragment();
    places.forEach((place, index) => {
      const item = document.createElement("li");
      item.className = "suggestion";
      item.id = `suggestion-${index}`;
      item.setAttribute("role", "option");
      item.setAttribute("aria-selected", "false");
      item.dataset.index = String(index);

      const copy = document.createElement("div");
      copy.className = "suggestion-copy";

      const name = document.createElement("span");
      name.className = "suggestion-name";
      name.textContent = place.name;

      const region = document.createElement("span");
      region.className = "suggestion-region";
      region.textContent = placeSubtitle(place) || "View forecast";

      copy.append(name, region);
      item.append(createIcon("pin", "suggestion-pin"), copy);
      item.addEventListener("click", () => selectPlace(place));
      fragment.append(item);
    });

    state.suggestions = places;
    state.activeIndex = -1;
    els.suggestions.append(fragment);
    els.suggestions.hidden = false;
    els.input.setAttribute("aria-expanded", "true");
  }

  function cancelGeocode() {
    if (state.debounceTimer !== null) {
      window.clearTimeout(state.debounceTimer);
      state.debounceTimer = null;
    }
    if (state.geocodeRequest) {
      state.geocodeRequest.abort();
      state.geocodeRequest = null;
    }
    state.geocodeFromSubmit = false;
    state.geocodeSeq += 1;
    els.searchForm.classList.remove("is-searching");
  }

  function runGeocode(query, fromSubmit) {
    const trimmed = String(query || "").trim();
    if (!trimmed) {
      cancelGeocode();
      hideSuggestions();
      setSearchError("Enter a city or town to see its forecast.");
      els.input.focus();
      return;
    }

    cancelGeocode();
    hideSuggestions();
    setSearchError("");

    const seq = state.geocodeSeq;
    const controller = new AbortController();
    state.geocodeRequest = controller;
    state.geocodeFromSubmit = Boolean(fromSubmit);
    els.searchForm.classList.add("is-searching");

    fetchJson(buildGeocodeUrl(trimmed), controller.signal)
      .then((payload) => {
        if (seq !== state.geocodeSeq) {
          return;
        }

        const places = parseGeocodeResults(payload).slice(0, 6);
        if (places.length === 0) {
          hideSuggestions();
          setSearchError(
            `No places found for “${trimmed}”. Check the spelling or try a nearby town.`
          );
          announce("No matching places found.");
          return;
        }

        if (fromSubmit && places.length === 1) {
          selectPlace(places[0]);
          return;
        }

        renderSuggestions(places);
        if (fromSubmit) {
          setActiveSuggestion(0);
          announce(
            `Found ${places.length} places. Choose one from the suggestions.`
          );
          els.input.focus();
        } else {
          announce(
            `${places.length} matching ${
              places.length === 1 ? "place is" : "places are"
            } available. Use the arrow keys to choose.`
          );
        }
      })
      .catch((error) => {
        if (error && error.name === "AbortError") {
          return;
        }
        if (seq !== state.geocodeSeq) {
          return;
        }
        hideSuggestions();
        setSearchError(
          "Couldn’t reach the place search. Check your connection and try again."
        );
      })
      .finally(() => {
        if (seq === state.geocodeSeq) {
          els.searchForm.classList.remove("is-searching");
          state.geocodeRequest = null;
          state.geocodeFromSubmit = false;
        }
      });
  }

  function selectPlace(place) {
    const cleanPlace = sanitizePlace(place);
    if (!cleanPlace) {
      return;
    }

    cancelGeocode();
    hideSuggestions();
    setSearchError("");

    state.place = cleanPlace;
    els.input.value = cleanPlace.name;
    writeSavedState();
    loadForecast(cleanPlace);
  }

  function handleInput() {
    cancelGeocode();
    hideSuggestions();
    setSearchError("");

    const query = els.input.value.trim();
    if (query.length < 2) {
      return;
    }

    state.debounceTimer = window.setTimeout(() => {
      state.debounceTimer = null;
      runGeocode(query, false);
    }, SEARCH_DELAY);
  }

  /* Forecast loading */

  function cancelForecast() {
    if (state.forecastRequest) {
      state.forecastRequest.abort();
      state.forecastRequest = null;
    }
    state.forecastSeq += 1;
  }

  function loadForecast(place) {
    cancelForecast();
    const seq = state.forecastSeq;
    const controller = new AbortController();
    state.forecastRequest = controller;
    state.forecast = null;

    setView("loading");
    els.loadingMessage.textContent = `Reading the sky in ${place.name}…`;
    document.title = `Loading ${place.name} — Weatherglass`;
    announce(`Loading the forecast for ${place.name}.`);

    fetchJson(buildForecastUrl(place), controller.signal)
      .then((payload) => {
        if (seq !== state.forecastSeq) {
          return;
        }
        const forecast = normalizeForecast(payload);
        state.forecast = forecast;
        renderWeather(place, forecast);
        setView("weather");

        const info = weatherInfo(
          forecast.current.weatherCode,
          forecast.current.isDay
        );
        announce(
          `Forecast loaded for ${place.name}. ${info.label}, ${displayTemperature(
            forecast.current.temperature,
            state.unit
          )}.`
        );
      })
      .catch((error) => {
        if (error && error.name === "AbortError") {
          return;
        }
        if (seq !== state.forecastSeq) {
          return;
        }
        showForecastError(place, error);
      })
      .finally(() => {
        if (seq === state.forecastSeq) {
          state.forecastRequest = null;
        }
      });
  }

  function showForecastError(place, error) {
    const incomplete =
      error instanceof Error && /Forecast data/.test(error.message);

    els.errorMessage.textContent = incomplete
      ? `The weather service sent an incomplete forecast for ${place.name}. Try again in a moment.`
      : `We couldn’t reach the weather service for ${place.name}. Check your connection and try again.`;
    document.title = "Forecast unavailable — Weatherglass";
    setView("error");
    announce(els.errorMessage.textContent);
  }

  /* Rendering */

  function renderWeather(place, forecast) {
    const { current, daily } = forecast;
    const info = weatherInfo(current.weatherCode, current.isDay);

    document.body.dataset.theme = themeName(
      current.weatherCode,
      current.isDay
    );
    document.title = `${place.name} — ${displayTemperature(
      current.temperature,
      state.unit
    )} ${info.label} | Weatherglass`;

    els.placeName.textContent = place.name;
    const region = describePlaceRegion(place);
    els.placeRegion.textContent = region;
    els.placeRegion.hidden = !region;

    els.currentDate.textContent = dateHeading(current.time);
    els.currentTime.textContent = `${clockLabel(current.time)} local time`;

    setIcon(els.heroIconUse, info.icon);
    const temperature = displayTemperature(current.temperature, state.unit);
    els.currentTemp.textContent = temperature.replace("°", "");
    els.tempAccessible.textContent = `${temperature.replace(
      "°",
      ""
    )} degrees ${unitName()}`;
    els.currentCondition.textContent = info.label;

    const feelsVisible = document.createElement("span");
    feelsVisible.setAttribute("aria-hidden", "true");
    feelsVisible.textContent = `Feels like ${displayTemperature(
      current.apparentTemperature,
      state.unit
    )}`;
    const feelsAccessible = document.createElement("span");
    feelsAccessible.className = "sr-only";
    feelsAccessible.textContent = accessibleTemperature(
      current.apparentTemperature,
      "Feels like "
    );
    els.feelsLike.replaceChildren(feelsVisible, feelsAccessible);

    els.windValue.textContent = displayWindSpeed(current.windSpeed, state.unit);
    els.windDirection.textContent = `From ${describeWind(
      current.windDirection
    )}`;
    els.humidityValue.textContent = `${Math.round(current.humidity)}%`;
    els.precipitationValue.textContent = displayPrecipitation(
      current.precipitation,
      state.unit
    );

    const today = daily[0];
    if (today) {
      const highPart = document.createElement("span");
      highPart.className = "today-range-part";
      const highVisible = document.createElement("span");
      highVisible.setAttribute("aria-hidden", "true");
      highVisible.textContent = `High ${displayTemperature(
        today.temperatureMax,
        state.unit
      )}`;
      const highAccessible = document.createElement("span");
      highAccessible.className = "sr-only";
      highAccessible.textContent = accessibleTemperature(
        today.temperatureMax,
        "High "
      );
      highPart.append(highVisible, highAccessible);

      const lowPart = document.createElement("span");
      lowPart.className = "today-range-part";
      const lowVisible = document.createElement("span");
      lowVisible.setAttribute("aria-hidden", "true");
      lowVisible.textContent = `low ${displayTemperature(
        today.temperatureMin,
        state.unit
      )}`;
      const lowAccessible = document.createElement("span");
      lowAccessible.className = "sr-only";
      lowAccessible.textContent = accessibleTemperature(
        today.temperatureMin,
        "low "
      );
      lowPart.append(lowVisible, lowAccessible);

      els.todayRange.replaceChildren(
        highPart,
        document.createTextNode(", "),
        lowPart
      );
    } else {
      els.todayRange.textContent = "Unavailable";
    }

    els.updatedAt.textContent = `Updated ${clockLabel(
      current.time
    )} local time`;

    renderHourly(forecast);
    renderDaily(forecast);
  }

  function renderHourly(forecast) {
    const hours = upcomingToday(forecast.hourly, forecast.current.time);
    els.hourlyList.textContent = "";

    if (hours.length === 0) {
      const empty = document.createElement("p");
      empty.className = "hourly-empty";
      empty.textContent =
        "No more hourly readings today. The days ahead are below.";
      els.hourlyList.append(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    hours.forEach((hour, index) => {
      const info = weatherInfo(hour.weatherCode, hour.isDay);
      const probability = Math.round(hour.precipitationProbability);

      const item = document.createElement("div");
      item.className = "hour";
      if (index === 0) {
        item.classList.add("hour--now");
      }
      item.setAttribute("role", "listitem");

      const time = document.createElement("span");
      time.className = "hour-time";
      time.textContent = index === 0 ? "Now" : hourLabel(hour.time);
      time.title = hourLabel(hour.time);

      const iconWrap = document.createElement("span");
      iconWrap.className = "hour-icon";
      iconWrap.setAttribute("aria-hidden", "true");
      iconWrap.append(createIcon(info.icon, "hour-glyph"));

      const temp = document.createElement("span");
      temp.className = "hour-temp";
      const tempVisible = document.createElement("span");
      tempVisible.setAttribute("aria-hidden", "true");
      tempVisible.textContent = displayTemperature(hour.temperature, state.unit);
      const tempAccessible = document.createElement("span");
      tempAccessible.className = "sr-only";
      tempAccessible.textContent = accessibleTemperature(hour.temperature);
      temp.append(tempVisible, tempAccessible);

      const condition = document.createElement("span");
      condition.className = "sr-only";
      condition.textContent = info.label;

      const rain = document.createElement("span");
      rain.className = "hour-rain";
      rain.dataset.low = String(probability < 10);
      rain.append(createIcon("drop", "rain-drop"));

      const rainValue = document.createElement("span");
      rainValue.textContent = `${probability}%`;

      const rainLabel = document.createElement("span");
      rainLabel.className = "sr-only";
      rainLabel.textContent = " chance of precipitation";

      rain.append(rainValue, rainLabel);
      item.append(time, iconWrap, temp, condition, rain);
      fragment.append(item);
    });

    els.hourlyList.append(fragment);
    els.hourlyList.scrollLeft = 0;
  }

  function renderDaily(forecast) {
    const days = forecast.daily;
    els.dailyList.textContent = "";

    if (!days || days.length === 0) {
      return;
    }

    if (els.dailyTitle) {
      els.dailyTitle.textContent = `Next ${days.length} ${
        days.length === 1 ? "day" : "days"
      }`;
    }

    const weekLow = Math.min(...days.map((day) => day.temperatureMin));
    const weekHigh = Math.max(...days.map((day) => day.temperatureMax));
    const spread = Math.max(weekHigh - weekLow, 1);

    const fragment = document.createDocumentFragment();
    days.forEach((day, index) => {
      const info = weatherInfo(day.weatherCode, true);
      const probability = Math.round(day.precipitationProbabilityMax);

      const item = document.createElement("li");
      item.className = "day";

      const nameWrap = document.createElement("div");
      nameWrap.className = "day-name";

      const weekday = document.createElement("strong");
      weekday.textContent = weekdayLabel(day.date, index);

      const date = document.createElement("span");
      date.className = "day-date";
      date.textContent = shortDateLabel(day.date);

      nameWrap.append(weekday, date);

      const condition = document.createElement("div");
      condition.className = "day-condition";

      const iconWrap = document.createElement("span");
      iconWrap.className = "day-icon";
      iconWrap.setAttribute("aria-hidden", "true");
      iconWrap.append(createIcon(info.icon, "day-glyph"));

      const conditionLabel = document.createElement("span");
      conditionLabel.className = "day-condition-label";
      conditionLabel.textContent = info.label;

      condition.append(iconWrap, conditionLabel);

      const range = document.createElement("div");
      range.className = "day-range";

      const low = document.createElement("span");
      low.className = "day-low";
      const lowVisible = document.createElement("span");
      lowVisible.setAttribute("aria-hidden", "true");
      lowVisible.textContent = `Low ${displayTemperature(
        day.temperatureMin,
        state.unit
      )}`;
      const lowSr = document.createElement("span");
      lowSr.className = "sr-only";
      lowSr.textContent = accessibleTemperature(day.temperatureMin, "Low ");
      low.append(lowVisible, lowSr);

      const track = document.createElement("div");
      track.className = "range-track";
      track.setAttribute("aria-hidden", "true");

      const fill = document.createElement("div");
      fill.className = "range-fill";

      const start = Math.min(
        100,
        Math.max(0, ((day.temperatureMin - weekLow) / spread) * 100)
      );
      const rawWidth =
        ((day.temperatureMax - day.temperatureMin) / spread) * 100;
      const width = Math.max(5, Math.min(rawWidth, 100 - start));

      fill.style.left = `${start}%`;
      fill.style.width = `${width}%`;
      track.append(fill);

      const high = document.createElement("span");
      high.className = "day-high";
      const highVisible = document.createElement("span");
      highVisible.setAttribute("aria-hidden", "true");
      highVisible.textContent = `High ${displayTemperature(
        day.temperatureMax,
        state.unit
      )}`;
      const highSr = document.createElement("span");
      highSr.className = "sr-only";
      highSr.textContent = accessibleTemperature(day.temperatureMax, "High ");
      high.append(highVisible, highSr);

      range.append(low, track, high);

      const rain = document.createElement("div");
      rain.className = "day-rain";
      rain.dataset.low = String(probability < 10);
      rain.append(createIcon("drop", "rain-drop"));

      const rainValue = document.createElement("span");
      rainValue.textContent = `${probability}%`;

      const rainLabel = document.createElement("span");
      rainLabel.className = "sr-only";
      rainLabel.textContent = " chance of precipitation";

      rain.append(rainValue, rainLabel);
      item.append(nameWrap, condition, range, rain);
      fragment.append(item);
    });

    els.dailyList.append(fragment);
  }

  /* Events and startup */

  function bindEvents() {
    els.searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = els.input.value.trim();

      if (!query) {
        cancelGeocode();
        hideSuggestions();
        setSearchError("Enter a city or town to see its forecast.");
        els.input.focus();
        return;
      }

      if (!els.suggestions.hidden && state.suggestions.length > 0) {
        if (state.activeIndex >= 0) {
          selectPlace(state.suggestions[state.activeIndex]);
        } else if (state.suggestions.length === 1) {
          selectPlace(state.suggestions[0]);
        } else {
          setActiveSuggestion(0);
          announce("Choose a place from the suggestions.");
          els.input.focus();
        }
        return;
      }

      runGeocode(query, true);
    });

    els.input.addEventListener("input", handleInput);

    els.input.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (els.suggestions.hidden || state.suggestions.length === 0) {
          return;
        }
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        const start = state.activeIndex < 0
          ? (step === 1 ? -1 : 0)
          : state.activeIndex;
        setActiveSuggestion(start + step);
        return;
      }

      if (event.key === "Enter") {
        if (
          !els.suggestions.hidden &&
          state.activeIndex >= 0 &&
          state.suggestions[state.activeIndex]
        ) {
          event.preventDefault();
          selectPlace(state.suggestions[state.activeIndex]);
        }
        return;
      }

      if (event.key === "Escape") {
        const wasOpen = !els.suggestions.hidden;
        const hadPending =
          state.debounceTimer !== null || state.geocodeRequest !== null;
        if (wasOpen || hadPending) {
          event.preventDefault();
          if (wasOpen) {
            hideSuggestions();
          }
          cancelGeocode();
          announce(wasOpen ? "Suggestions closed." : "Search cancelled.");
          return;
        }
      }

      if (event.key === "Tab") {
        if (!els.suggestions.hidden) {
          hideSuggestions();
        }
        if (!state.geocodeFromSubmit) {
          cancelGeocode();
        }
      }
    });

    els.searchForm.addEventListener("focusout", (event) => {
      const next = event.relatedTarget;
      if (
        next &&
        !els.searchForm.contains(next) &&
        !state.geocodeFromSubmit
      ) {
        cancelGeocode();
      }
    });

    document.addEventListener("pointerdown", (event) => {
      if (els.searchForm.contains(event.target)) {
        return;
      }
      if (!els.suggestions.hidden) {
        hideSuggestions();
      }
      const typeaheadSearching =
        els.searchForm.classList.contains("is-searching") &&
        !state.geocodeFromSubmit;
      if (state.debounceTimer !== null || typeaheadSearching) {
        cancelGeocode();
      }
    });

    els.unitButtons.forEach((button) => {
      button.addEventListener("click", () => chooseUnit(button.dataset.unit));
    });

    els.exampleButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const query = button.dataset.example || "";
        els.input.value = query;
        setSearchError("");
        els.input.focus();
        runGeocode(query, true);
      });
    });

    els.retryButton.addEventListener("click", () => {
      if (!state.place) {
        return;
      }
      loadForecast(state.place);
      els.main.focus({ preventScroll: true });
    });
  }

  function init() {
    const saved = readSavedState();
    state.unit = saved.unit;
    updateUnitUI();
    bindEvents();

    if (saved.place) {
      state.place = saved.place;
      els.input.value = saved.place.name;
      loadForecast(saved.place);
    } else {
      document.title = DEFAULT_TITLE;
      setView("welcome");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
