'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../weather-core.js');

function forecastFixture() {
  return {
    timezone: 'America/Chicago',
    current: {
      time: '2026-12-22T20:30',
      temperature_2m: 13.4,
      relative_humidity_2m: 89,
      apparent_temperature: 10.4,
      is_day: 0,
      precipitation: 0,
      weather_code: 3,
      wind_speed_10m: 24.7,
      wind_direction_10m: 177,
    },
    hourly: {
      time: [
        '2026-12-22T19:00',
        '2026-12-22T20:00',
        '2026-12-22T21:00',
        '2026-12-23T00:00',
      ],
      temperature_2m: [12.8, 13.4, 12.9, 9.1],
      precipitation_probability: [10, 20, 35, 50],
      precipitation: [0, 0, 0.4, 0.8],
      weather_code: [2, 3, 61, 61],
      is_day: [0, 0, 0, 0],
    },
    daily: {
      time: ['2026-12-22', '2026-12-23'],
      weather_code: [3, 61],
      temperature_2m_max: [14, 9],
      temperature_2m_min: [4, 1],
      precipitation_probability_max: [20, 80],
    },
  };
}

test('converts temperatures and labels units', () => {
  assert.equal(core.convertTemperature(0, 'c'), 0);
  assert.equal(core.convertTemperature(0, 'f'), 32);
  assert.equal(core.convertTemperature(100, 'f'), 212);
  assert.equal(core.convertTemperature(-40, 'f'), -40);
  assert.equal(core.convertTemperature(20, 'c'), 20);

  assert.deepEqual(core.unitLabels('c'), {
    temperature: '°C',
    wind: 'km/h',
    precipitation: 'mm',
  });
  assert.deepEqual(core.unitLabels('f'), {
    temperature: '°F',
    wind: 'mph',
    precipitation: 'in',
  });
});

test('converts and formats wind and precipitation', () => {
  assert.ok(Math.abs(core.convertWindSpeed(100, 'f') - 62.1371) < 0.0001);
  assert.equal(core.convertWindSpeed(100, 'c'), 100);
  assert.ok(Math.abs(core.convertPrecipitation(25.4, 'f') - 1) < 0.0000001);
  assert.equal(core.convertPrecipitation(25.4, 'c'), 25.4);
});

test('formats readings without negative zero', () => {
  assert.equal(core.displayTemperature(21.6, 'c'), '22°');
  assert.equal(core.displayTemperature(-0.2, 'c'), '0°');
  assert.equal(core.displayTemperature(0, 'f'), '32°');

  assert.equal(core.displayWindSpeed(24.7, 'c'), '25 km/h');
  assert.equal(core.displayWindSpeed(24.7, 'f'), '15 mph');

  assert.equal(core.displayPrecipitation(0, 'c'), '0 mm');
  assert.equal(core.displayPrecipitation(2.5, 'c'), '2.5 mm');
  assert.equal(core.displayPrecipitation(2.54, 'f'), '0.10 in');
  assert.equal(core.displayPrecipitation(25.4, 'f'), '1.00 in');
});

test('describes every supported weather code and tone', () => {
  assert.deepEqual(core.weatherInfo(0, true), {
    label: 'Clear',
    icon: 'sun',
    tone: 'clear',
  });
  assert.deepEqual(core.weatherInfo(0, false), {
    label: 'Clear',
    icon: 'moon',
    tone: 'clear',
  });
  assert.deepEqual(core.weatherInfo(1, false), {
    label: 'Mainly clear',
    icon: 'moon',
    tone: 'clear',
  });
  assert.deepEqual(core.weatherInfo(2, true), {
    label: 'Partly cloudy',
    icon: 'partly-day',
    tone: 'clear',
  });
  assert.deepEqual(core.weatherInfo(2, false), {
    label: 'Partly cloudy',
    icon: 'partly-night',
    tone: 'clear',
  });
  assert.deepEqual(core.weatherInfo(3, true), {
    label: 'Overcast',
    icon: 'cloud',
    tone: 'cloudy',
  });
  assert.deepEqual(core.weatherInfo(48, true), {
    label: 'Fog',
    icon: 'fog',
    tone: 'cloudy',
  });
  assert.deepEqual(core.weatherInfo(51, true), {
    label: 'Light drizzle',
    icon: 'drizzle',
    tone: 'rain',
  });
  assert.deepEqual(core.weatherInfo(57, true), {
    label: 'Freezing drizzle',
    icon: 'drizzle',
    tone: 'rain',
  });
  assert.deepEqual(core.weatherInfo(63, true), {
    label: 'Rain',
    icon: 'rain',
    tone: 'rain',
  });
  assert.deepEqual(core.weatherInfo(67, true), {
    label: 'Freezing rain',
    icon: 'rain',
    tone: 'rain',
  });
  assert.deepEqual(core.weatherInfo(73, true), {
    label: 'Snow',
    icon: 'snow',
    tone: 'snow',
  });
  assert.deepEqual(core.weatherInfo(77, true), {
    label: 'Snow grains',
    icon: 'snow',
    tone: 'snow',
  });
  assert.deepEqual(core.weatherInfo(81, true), {
    label: 'Showers',
    icon: 'rain',
    tone: 'rain',
  });
  assert.deepEqual(core.weatherInfo(86, true), {
    label: 'Heavy snow showers',
    icon: 'snow',
    tone: 'snow',
  });
  assert.deepEqual(core.weatherInfo(95, true), {
    label: 'Thunderstorm',
    icon: 'thunder',
    tone: 'storm',
  });
  assert.deepEqual(core.weatherInfo(99, true), {
    label: 'Thunderstorm with hail',
    icon: 'thunder',
    tone: 'storm',
  });
  assert.deepEqual(core.weatherInfo(12345, true), {
    label: 'Conditions unavailable',
    icon: 'cloud',
    tone: 'cloudy',
  });
});

test('maps conditions and daylight to an atmosphere theme', () => {
  assert.equal(core.themeName(0, true), 'day-clear');
  assert.equal(core.themeName(0, false), 'night-clear');
  assert.equal(core.themeName(2, true), 'day-clear');
  assert.equal(core.themeName(3, true), 'day-cloudy');
  assert.equal(core.themeName(3, false), 'night-cloudy');
  assert.equal(core.themeName(45, true), 'day-cloudy');
  assert.equal(core.themeName(61, true), 'rain');
  assert.equal(core.themeName(71, false), 'snow');
  assert.equal(core.themeName(95, false), 'storm');
});

test('turns wind degrees into compass directions', () => {
  const cases = [
    [0, 'N'],
    [22, 'N'],
    [45, 'NE'],
    [90, 'E'],
    [135, 'SE'],
    [180, 'S'],
    [225, 'SW'],
    [270, 'W'],
    [315, 'NW'],
    [350, 'N'],
    [360, 'N'],
    [-45, 'NW'],
  ];
  for (const [degrees, expected] of cases) {
    assert.equal(core.windDirection(degrees), expected, `${degrees}°`);
  }
});

test('normalizes valid place results and drops unusable ones', () => {
  const payload = {
    results: [
      {
        id: 4250542,
        name: 'Springfield',
        latitude: 39.80172,
        longitude: -89.64371,
        country: 'United States',
        admin1: 'Illinois',
        timezone: 'America/Chicago',
        population: 114394,
      },
      { name: 'Bad latitude', latitude: 'north', longitude: 10 },
      { name: 'Out of range', latitude: 120, longitude: 10 },
      null,
      { name: 'No coordinates' },
    ],
  };

  assert.deepEqual(core.parseGeocodeResults(payload), [
    {
      id: 4250542,
      name: 'Springfield',
      latitude: 39.80172,
      longitude: -89.64371,
      country: 'United States',
      admin1: 'Illinois',
      timezone: 'America/Chicago',
    },
  ]);
  assert.deepEqual(core.parseGeocodeResults({}), []);
  assert.deepEqual(core.parseGeocodeResults({ results: 'none' }), []);
  assert.deepEqual(core.parseGeocodeResults(null), []);
});

test('formats place subtitles and headings without repetition', () => {
  assert.equal(
    core.placeSubtitle({
      name: 'Springfield',
      admin1: 'Illinois',
      country: 'United States',
    }),
    'Illinois, United States',
  );
  assert.equal(
    core.placeSubtitle({
      name: 'Singapore',
      admin1: 'Singapore',
      country: 'Singapore',
    }),
    'Singapore',
  );
  assert.equal(
    core.placeRegion({
      name: 'Springfield',
      admin1: 'Illinois',
      country: 'United States',
    }),
    'Illinois, United States',
  );
  assert.equal(
    core.placeRegion({
      name: 'Singapore',
      admin1: 'Singapore',
      country: 'Singapore',
    }),
    '',
  );
  assert.equal(core.placeRegion({ name: 'Nowhere', admin1: '', country: '' }), '');
});

test('builds trimmed, encoded geocoding and forecast URLs', () => {
  const geocode = new URL(core.buildGeocodeUrl('  New York  '));
  assert.equal(geocode.origin, 'https://geocoding-api.open-meteo.com');
  assert.equal(geocode.pathname, '/v1/search');
  assert.equal(geocode.searchParams.get('name'), 'New York');
  assert.equal(geocode.searchParams.get('count'), '6');
  assert.equal(geocode.searchParams.get('language'), 'en');
  assert.equal(geocode.searchParams.get('format'), 'json');

  const forecast = new URL(
    core.buildForecastUrl({ latitude: 39.8, longitude: -89.64 }),
  );
  assert.equal(forecast.origin, 'https://api.open-meteo.com');
  assert.equal(forecast.pathname, '/v1/forecast');
  assert.equal(forecast.searchParams.get('latitude'), '39.8');
  assert.equal(forecast.searchParams.get('longitude'), '-89.64');
  assert.equal(forecast.searchParams.get('timezone'), 'auto');
  assert.equal(forecast.searchParams.get('forecast_days'), '7');
  assert.equal(forecast.searchParams.get('temperature_unit'), 'celsius');
  assert.equal(forecast.searchParams.get('wind_speed_unit'), 'kmh');
  assert.equal(forecast.searchParams.get('precipitation_unit'), 'mm');

  const current = forecast.searchParams.get('current').split(',');
  for (const field of [
    'temperature_2m',
    'relative_humidity_2m',
    'apparent_temperature',
    'is_day',
    'precipitation',
    'weather_code',
    'wind_speed_10m',
    'wind_direction_10m',
  ]) {
    assert.ok(current.includes(field), `current includes ${field}`);
  }

  const hourly = forecast.searchParams.get('hourly').split(',');
  for (const field of [
    'temperature_2m',
    'precipitation_probability',
    'precipitation',
    'weather_code',
    'is_day',
  ]) {
    assert.ok(hourly.includes(field), `hourly includes ${field}`);
  }

  const daily = forecast.searchParams.get('daily').split(',');
  for (const field of [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'precipitation_probability_max',
  ]) {
    assert.ok(daily.includes(field), `daily includes ${field}`);
  }
});

test('normalizes a valid forecast response to the app shape', () => {
  const result = core.normalizeForecast(forecastFixture());

  assert.equal(result.timezone, 'America/Chicago');
  assert.deepEqual(result.current, {
    time: '2026-12-22T20:30',
    temperature: 13.4,
    humidity: 89,
    apparentTemperature: 10.4,
    isDay: false,
    precipitation: 0,
    weatherCode: 3,
    windSpeed: 24.7,
    windDirection: 177,
  });
  assert.deepEqual(result.hourly, [
    {
      time: '2026-12-22T19:00',
      temperature: 12.8,
      precipitationProbability: 10,
      precipitation: 0,
      weatherCode: 2,
      isDay: false,
    },
    {
      time: '2026-12-22T20:00',
      temperature: 13.4,
      precipitationProbability: 20,
      precipitation: 0,
      weatherCode: 3,
      isDay: false,
    },
    {
      time: '2026-12-22T21:00',
      temperature: 12.9,
      precipitationProbability: 35,
      precipitation: 0.4,
      weatherCode: 61,
      isDay: false,
    },
    {
      time: '2026-12-23T00:00',
      temperature: 9.1,
      precipitationProbability: 50,
      precipitation: 0.8,
      weatherCode: 61,
      isDay: false,
    },
  ]);
  assert.deepEqual(result.daily, [
    {
      date: '2026-12-22',
      weatherCode: 3,
      temperatureMax: 14,
      temperatureMin: 4,
      precipitationProbabilityMax: 20,
    },
    {
      date: '2026-12-23',
      weatherCode: 61,
      temperatureMax: 9,
      temperatureMin: 1,
      precipitationProbabilityMax: 80,
    },
  ]);
});

test('normalizes daylight to a boolean and keeps no more than seven days', () => {
  const fixture = forecastFixture();
  fixture.current.is_day = 1;
  const sevenDays = Array.from({ length: 8 }, (_, index) => `2026-12-${22 + index}`);
  fixture.daily = {
    time: sevenDays,
    weather_code: sevenDays.map(() => 0),
    temperature_2m_max: sevenDays.map(() => 12),
    temperature_2m_min: sevenDays.map(() => 3),
    precipitation_probability_max: sevenDays.map(() => 10),
  };

  const result = core.normalizeForecast(fixture);
  assert.equal(result.current.isDay, true);
  assert.equal(result.daily.length, 7);
});

test('rejects malformed forecast responses with a useful error', () => {
  const missingCurrent = forecastFixture();
  delete missingCurrent.current;
  assert.throws(() => core.normalizeForecast(missingCurrent), /Forecast data/);

  const missingHourlyValues = forecastFixture();
  missingHourlyValues.hourly.temperature_2m.pop();
  assert.throws(() => core.normalizeForecast(missingHourlyValues), /Forecast data/);

  const missingHourlyDaylight = forecastFixture();
  delete missingHourlyDaylight.hourly.is_day;
  assert.throws(() => core.normalizeForecast(missingHourlyDaylight), /Forecast data/);

  const nonNumericCurrent = forecastFixture();
  nonNumericCurrent.current.temperature_2m = 'warm';
  assert.throws(() => core.normalizeForecast(nonNumericCurrent), /Forecast data/);

  const nullCurrent = forecastFixture();
  nullCurrent.current.temperature_2m = null;
  assert.throws(() => core.normalizeForecast(nullCurrent), /Forecast data/);

  const missingDaily = forecastFixture();
  missingDaily.daily = null;
  assert.throws(() => core.normalizeForecast(missingDaily), /Forecast data/);

  assert.throws(() => core.normalizeForecast(null), /Forecast data/);
});

test('rejects impossible calendar dates, bad times and trailing timestamp text', () => {
  const cases = [
    ['impossible current date and time', (fixture) => {
      fixture.current.time = '2026-13-40T25:99';
    }],
    ['impossible current calendar date', (fixture) => {
      fixture.current.time = '2026-02-31T10:00';
    }],
    ['trailing current timestamp text', (fixture) => {
      fixture.current.time = '2026-12-22T20:30garbage';
    }],
    ['invalid hourly hour', (fixture) => {
      fixture.hourly.time[1] = '2026-12-22T24:00';
    }],
    ['invalid hourly minute', (fixture) => {
      fixture.hourly.time[1] = '2026-12-22T20:60';
    }],
    ['unexpected hourly timezone suffix', (fixture) => {
      fixture.hourly.time[1] = '2026-12-22T20:00Z';
    }],
    ['impossible daily date', (fixture) => {
      fixture.daily.time[1] = '2026-02-30';
    }],
    ['trailing daily date text', (fixture) => {
      fixture.daily.time[1] = '2026-12-23extra';
    }],
  ];

  for (const [label, mutate] of cases) {
    const fixture = forecastFixture();
    mutate(fixture);
    assert.throws(
      () => core.normalizeForecast(fixture),
      /Forecast data/,
      label,
    );
  }
});

test('accepts valid timestamps with optional seconds and leap day dates', () => {
  const fixture = forecastFixture();
  fixture.current.time = '2028-02-29T20:30:15';
  fixture.daily.time = ['2028-02-29', '2028-03-01'];
  const result = core.normalizeForecast(fixture);
  assert.equal(result.current.time, '2028-02-29T20:30:15');
  assert.equal(core.dateHeading(result.current.time), 'Tuesday, February 29');
});

test('rejects physically implausible forecast values', () => {
  const cases = [
    ['humidity above 100', (fixture) => {
      fixture.current.relative_humidity_2m = 101;
    }],
    ['negative humidity', (fixture) => {
      fixture.current.relative_humidity_2m = -1;
    }],
    ['negative current precipitation', (fixture) => {
      fixture.current.precipitation = -0.1;
    }],
    ['absurd current precipitation', (fixture) => {
      fixture.current.precipitation = 1001;
    }],
    ['wind speed beyond range', (fixture) => {
      fixture.current.wind_speed_10m = 501;
    }],
    ['wind direction beyond 360', (fixture) => {
      fixture.current.wind_direction_10m = 361;
    }],
    ['negative wind direction', (fixture) => {
      fixture.current.wind_direction_10m = -1;
    }],
    ['weather code outside WMO scale', (fixture) => {
      fixture.current.weather_code = 100;
    }],
    ['fractional weather code', (fixture) => {
      fixture.current.weather_code = 1.5;
    }],
    ['daylight flag other than 0 or 1', (fixture) => {
      fixture.current.is_day = 2;
    }],
    ['absurd current temperature', (fixture) => {
      fixture.current.temperature_2m = 80;
    }],
    ['absurd apparent temperature', (fixture) => {
      fixture.current.apparent_temperature = -130;
    }],
    ['hourly probability above 100', (fixture) => {
      fixture.hourly.precipitation_probability[1] = 101;
    }],
    ['negative hourly precipitation', (fixture) => {
      fixture.hourly.precipitation[0] = -0.5;
    }],
    ['hourly daylight flag other than 0 or 1', (fixture) => {
      fixture.hourly.is_day[0] = 3;
    }],
    ['absurd hourly temperature', (fixture) => {
      fixture.hourly.temperature_2m[0] = -101;
    }],
    ['hourly weather code outside WMO scale', (fixture) => {
      fixture.hourly.weather_code[0] = -1;
    }],
    ['daily probability above 100', (fixture) => {
      fixture.daily.precipitation_probability_max[0] = 250;
    }],
    ['absurd daily high temperature', (fixture) => {
      fixture.daily.temperature_2m_max[0] = 90;
    }],
    ['absurd daily low temperature', (fixture) => {
      fixture.daily.temperature_2m_min[0] = -150;
    }],
  ];

  for (const [label, mutate] of cases) {
    const fixture = forecastFixture();
    mutate(fixture);
    assert.throws(
      () => core.normalizeForecast(fixture),
      /Forecast data/,
      label,
    );
  }

  const boundary = forecastFixture();
  boundary.current.relative_humidity_2m = 100;
  boundary.current.wind_speed_10m = 500;
  boundary.current.wind_direction_10m = 360;
  boundary.current.precipitation = 1000;
  boundary.current.weather_code = 99;
  assert.doesNotThrow(() => core.normalizeForecast(boundary));
});

test('keeps only the remaining hours of the current local day', () => {
  const hourly = core.normalizeForecast(forecastFixture()).hourly;

  assert.deepEqual(
    core.upcomingToday(hourly, '2026-12-22T20:30').map((hour) => hour.time),
    ['2026-12-22T20:00', '2026-12-22T21:00'],
  );
  assert.deepEqual(
    core.upcomingToday(hourly, '2026-12-22T00:05').map((hour) => hour.time),
    [
      '2026-12-22T19:00',
      '2026-12-22T20:00',
      '2026-12-22T21:00',
    ],
  );
  assert.deepEqual(core.upcomingToday(hourly, '2026-12-23T22:00'), []);
});

test('formats local timestamps without consulting the browser timezone', () => {
  assert.equal(core.hourLabel('2026-12-22T20:00'), '20:00');
  assert.equal(core.hourLabel('2026-12-22T00:00'), '00:00');
  assert.equal(core.clockLabel('2026-12-22T20:30'), '20:30');
  assert.equal(core.dateHeading('2026-12-22T20:30'), 'Tuesday, December 22');
  assert.equal(core.dateHeading('2027-01-01T00:05'), 'Friday, January 1');
});

test('formats daily labels from calendar parts, not UTC parsing', () => {
  assert.equal(core.weekdayLabel('2026-12-22', 0), 'Today');
  assert.equal(core.weekdayLabel('2026-12-23', 1), 'Wed');
  assert.equal(core.weekdayLabel('2026-12-24', 2), 'Thu');
  assert.equal(core.shortDateLabel('2026-12-24'), 'Dec 24');
  assert.equal(core.shortDateLabel('2027-01-01'), 'Jan 1');
});
