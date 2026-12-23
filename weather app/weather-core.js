(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = core;
  } else {
    root.WeatherCore = core;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WEEKDAYS = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ];
  const MONTHS = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

  const CURRENT_FIELDS = [
    'temperature_2m',
    'relative_humidity_2m',
    'apparent_temperature',
    'is_day',
    'precipitation',
    'weather_code',
    'wind_speed_10m',
    'wind_direction_10m',
  ];
  const HOURLY_FIELDS = [
    'temperature_2m',
    'precipitation_probability',
    'precipitation',
    'weather_code',
    'is_day',
  ];
  const DAILY_FIELDS = [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'precipitation_probability_max',
  ];

  const WEATHER_CODES = {
    0: ['Clear', 'clear'],
    1: ['Mainly clear', 'clear'],
    2: ['Partly cloudy', 'clear'],
    3: ['Overcast', 'cloudy'],
    45: ['Fog', 'cloudy'],
    48: ['Fog', 'cloudy'],
    51: ['Light drizzle', 'rain'],
    53: ['Drizzle', 'rain'],
    55: ['Heavy drizzle', 'rain'],
    56: ['Freezing drizzle', 'rain'],
    57: ['Freezing drizzle', 'rain'],
    61: ['Light rain', 'rain'],
    63: ['Rain', 'rain'],
    65: ['Heavy rain', 'rain'],
    66: ['Freezing rain', 'rain'],
    67: ['Freezing rain', 'rain'],
    71: ['Light snow', 'snow'],
    73: ['Snow', 'snow'],
    75: ['Heavy snow', 'snow'],
    77: ['Snow grains', 'snow'],
    80: ['Light showers', 'rain'],
    81: ['Showers', 'rain'],
    82: ['Heavy showers', 'rain'],
    85: ['Snow showers', 'snow'],
    86: ['Heavy snow showers', 'snow'],
    95: ['Thunderstorm', 'storm'],
    96: ['Thunderstorm with hail', 'storm'],
    99: ['Thunderstorm with hail', 'storm'],
  };

  function isUnitF(unit) {
    return unit === 'f';
  }

  function convertTemperature(celsius, unit) {
    return isUnitF(unit) ? (celsius * 9) / 5 + 32 : celsius;
  }

  function convertWindSpeed(kmh, unit) {
    return isUnitF(unit) ? kmh * 0.621371 : kmh;
  }

  function convertPrecipitation(mm, unit) {
    return isUnitF(unit) ? mm / 25.4 : mm;
  }

  function unitLabels(unit) {
    return isUnitF(unit)
      ? { temperature: '°F', wind: 'mph', precipitation: 'in' }
      : { temperature: '°C', wind: 'km/h', precipitation: 'mm' };
  }

  function rounded(value) {
    const result = Math.round(value);
    return Object.is(result, -0) ? 0 : result;
  }

  function displayTemperature(celsius, unit) {
    return `${rounded(convertTemperature(celsius, unit))}°`;
  }

  function displayWindSpeed(kmh, unit) {
    return `${rounded(convertWindSpeed(kmh, unit))} ${unitLabels(unit).wind}`;
  }

  function displayPrecipitation(mm, unit) {
    const converted = convertPrecipitation(mm, unit);
    const text = isUnitF(unit)
      ? converted.toFixed(2)
      : String(Number(converted.toFixed(1)));
    return `${text === '-0.00' ? '0.00' : text} ${unitLabels(unit).precipitation}`;
  }

  function weatherInfo(code, isDay) {
    const entry = WEATHER_CODES[code];
    if (!entry) {
      return {
        label: 'Conditions unavailable',
        icon: 'cloud',
        tone: 'cloudy',
      };
    }

    const [label, tone] = entry;
    const daylight = isDay !== false;
    let icon;

    if (code === 0 || code === 1) {
      icon = daylight ? 'sun' : 'moon';
    } else if (code === 2) {
      icon = daylight ? 'partly-day' : 'partly-night';
    } else if (tone === 'cloudy') {
      icon = code === 45 || code === 48 ? 'fog' : 'cloud';
    } else if (tone === 'rain') {
      icon = code === 51 || code === 53 || code === 55 || code === 56 || code === 57
        ? 'drizzle'
        : 'rain';
    } else if (tone === 'snow') {
      icon = 'snow';
    } else {
      icon = 'thunder';
    }

    return { label, icon, tone };
  }

  function themeName(code, isDay) {
    const { tone } = weatherInfo(code, isDay);
    if (tone === 'clear') {
      return isDay === false ? 'night-clear' : 'day-clear';
    }
    if (tone === 'cloudy') {
      return isDay === false ? 'night-cloudy' : 'day-cloudy';
    }
    return tone;
  }

  function windDirection(degrees) {
    const normalized = ((degrees % 360) + 360) % 360;
    return COMPASS[Math.round(normalized / 45) % 8];
  }

  function cleanText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function isValidCoordinate(latitude, longitude) {
    return (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    );
  }

  function parseGeocodeResults(payload) {
    if (!payload || !Array.isArray(payload.results)) {
      return [];
    }

    return payload.results
      .filter((item) => {
        return (
          item &&
          cleanText(item.name) &&
          isValidCoordinate(item.latitude, item.longitude)
        );
      })
      .map((item) => ({
        id: Number.isFinite(item.id) ? item.id : null,
        name: cleanText(item.name),
        latitude: item.latitude,
        longitude: item.longitude,
        country: cleanText(item.country),
        admin1: cleanText(item.admin1),
        timezone: cleanText(item.timezone),
      }));
  }

  function uniqueParts(parts) {
    const seen = new Set();
    return parts.filter((part) => {
      const text = cleanText(part);
      const key = text.toLowerCase();
      if (!text || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
  }

  function placeSubtitle(place) {
    if (!place) {
      return '';
    }
    return uniqueParts([place.admin1, place.country]).join(', ');
  }

  function placeRegion(place) {
    if (!place) {
      return '';
    }
    const name = cleanText(place.name).toLowerCase();
    return uniqueParts([place.admin1, place.country])
      .filter((part) => part.toLowerCase() !== name)
      .join(', ');
  }

  function buildGeocodeUrl(query) {
    const params = new URLSearchParams({
      name: String(query).trim(),
      count: '6',
      language: 'en',
      format: 'json',
    });
    return `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
  }

  function buildForecastUrl(place) {
    const params = new URLSearchParams({
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      current: CURRENT_FIELDS.join(','),
      hourly: HOURLY_FIELDS.join(','),
      daily: DAILY_FIELDS.join(','),
      timezone: 'auto',
      forecast_days: '7',
      temperature_unit: 'celsius',
      wind_speed_unit: 'kmh',
      precipitation_unit: 'mm',
    });
    return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  }

  function invalidForecast() {
    throw new Error('Forecast data is incomplete or invalid.');
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isValidDateParts(year, month, day) {
    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      year < 1 ||
      month < 1 ||
      month > 12 ||
      day < 1
    ) {
      return false;
    }
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [
      31,
      leap ? 29 : 28,
      31,
      30,
      31,
      30,
      31,
      31,
      30,
      31,
      30,
      31,
    ];
    return day <= daysInMonth[month - 1];
  }

  function parseIsoDate(value) {
    if (typeof value !== 'string') {
      return null;
    }
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) {
      return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidDateParts(year, month, day)) {
      return null;
    }
    return { year, month, day };
  }

  function parseIsoDateTime(value) {
    if (typeof value !== 'string') {
      return null;
    }
    const match =
      /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
    if (!match) {
      return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] === undefined ? 0 : Number(match[6]);
    if (
      !isValidDateParts(year, month, day) ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }
    return { year, month, day, hour, minute, second };
  }

  function isIsoDateTime(value) {
    return parseIsoDateTime(value) !== null;
  }

  function isIsoDate(value) {
    return parseIsoDate(value) !== null;
  }

  function inRange(value, min, max) {
    return Number.isFinite(value) && value >= min && value <= max;
  }

  const FIELD_VALIDATORS = {
    temperature_2m: (value) => inRange(value, -100, 70),
    relative_humidity_2m: (value) => inRange(value, 0, 100),
    apparent_temperature: (value) => inRange(value, -120, 80),
    is_day: (value) => value === 0 || value === 1,
    precipitation: (value) => inRange(value, 0, 1000),
    weather_code: (value) =>
      Number.isInteger(value) && value >= 0 && value <= 99,
    wind_speed_10m: (value) => inRange(value, 0, 500),
    wind_direction_10m: (value) => inRange(value, 0, 360),
    precipitation_probability: (value) => inRange(value, 0, 100),
    temperature_2m_max: (value) => inRange(value, -100, 70),
    temperature_2m_min: (value) => inRange(value, -100, 70),
    precipitation_probability_max: (value) => inRange(value, 0, 100),
  };

  function isValidField(field, value) {
    const validate = FIELD_VALIDATORS[field];
    return Boolean(validate && validate(value));
  }

  function numericSeries(series, length, field) {
    if (!Array.isArray(series) || series.length !== length) {
      invalidForecast();
    }
    for (let index = 0; index < series.length; index += 1) {
      if (!isValidField(field, series[index])) {
        invalidForecast();
      }
    }
    return series;
  }

  function normalizeForecast(payload) {
    if (!isObject(payload) || !isObject(payload.current)) {
      invalidForecast();
    }

    const current = payload.current;
    if (!isIsoDateTime(current.time)) {
      invalidForecast();
    }
    for (const field of CURRENT_FIELDS) {
      if (!isValidField(field, current[field])) {
        invalidForecast();
      }
    }

    if (
      !isObject(payload.hourly) ||
      !Array.isArray(payload.hourly.time) ||
      payload.hourly.time.length === 0
    ) {
      invalidForecast();
    }
    const hourlyLength = payload.hourly.time.length;
    if (!payload.hourly.time.every(isIsoDateTime)) {
      invalidForecast();
    }
    const hourlySeries = {};
    for (const field of HOURLY_FIELDS) {
      hourlySeries[field] = numericSeries(
        payload.hourly[field],
        hourlyLength,
        field,
      );
    }

    if (
      !isObject(payload.daily) ||
      !Array.isArray(payload.daily.time) ||
      payload.daily.time.length === 0
    ) {
      invalidForecast();
    }
    const dailyLength = payload.daily.time.length;
    if (!payload.daily.time.every(isIsoDate)) {
      invalidForecast();
    }
    const dailySeries = {};
    for (const field of DAILY_FIELDS) {
      dailySeries[field] = numericSeries(
        payload.daily[field],
        dailyLength,
        field,
      );
    }

    return {
      timezone: cleanText(payload.timezone),
      current: {
        time: current.time,
        temperature: current.temperature_2m,
        humidity: current.relative_humidity_2m,
        apparentTemperature: current.apparent_temperature,
        isDay: Boolean(current.is_day),
        precipitation: current.precipitation,
        weatherCode: current.weather_code,
        windSpeed: current.wind_speed_10m,
        windDirection: current.wind_direction_10m,
      },
      hourly: payload.hourly.time.map((time, index) => ({
        time,
        temperature: hourlySeries.temperature_2m[index],
        precipitationProbability: hourlySeries.precipitation_probability[index],
        precipitation: hourlySeries.precipitation[index],
        weatherCode: hourlySeries.weather_code[index],
        isDay: Boolean(hourlySeries.is_day[index]),
      })),
      daily: payload.daily.time.slice(0, 7).map((date, index) => ({
        date,
        weatherCode: dailySeries.weather_code[index],
        temperatureMax: dailySeries.temperature_2m_max[index],
        temperatureMin: dailySeries.temperature_2m_min[index],
        precipitationProbabilityMax:
          dailySeries.precipitation_probability_max[index],
      })),
    };
  }

  function upcomingToday(hourly, currentTime) {
    if (!Array.isArray(hourly) || !isIsoDateTime(currentTime)) {
      return [];
    }
    const day = currentTime.slice(0, 10);
    const hourPrefix = currentTime.slice(0, 13);
    return hourly.filter((hour) => {
      return (
        hour &&
        isIsoDateTime(hour.time) &&
        hour.time.slice(0, 10) === day &&
        hour.time.slice(0, 13) >= hourPrefix
      );
    });
  }

  function hourLabel(iso) {
    return isIsoDateTime(iso) ? iso.slice(11, 16) : '';
  }

  function clockLabel(iso) {
    return isIsoDateTime(iso) ? iso.slice(11, 16) : '';
  }

  function dateParts(dateString) {
    let parts = parseIsoDate(dateString);
    if (!parts && isIsoDateTime(dateString)) {
      parts = parseIsoDate(dateString.slice(0, 10));
    }
    if (!parts) {
      return null;
    }
    const date = new Date(0);
    date.setUTCFullYear(parts.year, parts.month - 1, parts.day);
    return { ...parts, weekday: date.getUTCDay() };
  }

  function dateHeading(iso) {
    const parts = dateParts(iso);
    if (!parts) {
      return '';
    }
    return `${WEEKDAYS[parts.weekday]}, ${MONTHS[parts.month - 1]} ${parts.day}`;
  }

  function weekdayLabel(dateString, index) {
    if (index === 0) {
      return 'Today';
    }
    const parts = dateParts(dateString);
    return parts ? WEEKDAYS[parts.weekday].slice(0, 3) : '';
  }

  function shortDateLabel(dateString) {
    const parts = dateParts(dateString);
    return parts ? `${MONTHS[parts.month - 1].slice(0, 3)} ${parts.day}` : '';
  }

  return {
    convertTemperature,
    convertWindSpeed,
    convertPrecipitation,
    unitLabels,
    displayTemperature,
    displayWindSpeed,
    displayPrecipitation,
    weatherInfo,
    themeName,
    windDirection,
    parseGeocodeResults,
    placeSubtitle,
    placeRegion,
    buildGeocodeUrl,
    buildForecastUrl,
    normalizeForecast,
    upcomingToday,
    hourLabel,
    clockLabel,
    dateHeading,
    weekdayLabel,
    shortDateLabel,
  };
});
