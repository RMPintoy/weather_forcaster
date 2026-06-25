const { useEffect, useRef, useState } = React;
const h = React.createElement;

const WEATHER_COLOR_MAP = {
  clear: ['#6faed8', '#3f78b8'],
  cloudy: ['#8ea6bf', '#5b7188'],
  rain: ['#244a86', '#102743'],
  windy: ['#68b7ff', '#2d6fb9'],
  snow: ['#d9edff', '#7a92b8'],
  storm: ['#f7b267', '#5c4d7d'],
};

const WEATHER_ICONS = {
  sunny: 'sunny.png',
  rainy: 'rainy.png',
  windy: 'windy.png',
  cloudy: 'cloudy.png',
};

const HOURS_PER_PAGE = 6;

function formatPlaceLabel(place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join(', ');
}

function normalizeSearchValue(value) {
  return value.trim().toLowerCase();
}

function hasCoordinates(place) {
  return Number.isFinite(place?.latitude) && Number.isFinite(place?.longitude);
}

function getWeatherTheme(code, windSpeed = 0) {
  if (windSpeed >= 28) return WEATHER_COLOR_MAP.windy;
  if (code >= 95) return WEATHER_COLOR_MAP.storm;
  if (code >= 71 && code <= 77) return WEATHER_COLOR_MAP.snow;
  if (code >= 51 && code <= 67) return WEATHER_COLOR_MAP.rain;
  if (code >= 80 && code <= 82) return WEATHER_COLOR_MAP.rain;
  if (code === 0 || code === 1) return WEATHER_COLOR_MAP.clear;
  if (code === 2 || code === 3) return WEATHER_COLOR_MAP.cloudy;
  if (code >= 45 && code <= 48) return WEATHER_COLOR_MAP.cloudy;
  return WEATHER_COLOR_MAP.cloudy;
}

function getWeatherBackground(code, windSpeed = 0) {
  if (windSpeed >= 28) {
    return `
      radial-gradient(circle at 18% 20%, rgba(150, 220, 255, 0.42), transparent 26%),
      radial-gradient(circle at 82% 22%, rgba(104, 183, 255, 0.24), transparent 22%),
      linear-gradient(145deg, #7dc9ff 0%, #4d97e3 48%, #24548a 100%)
    `;
  }

  if (code >= 95) {
    return `
      radial-gradient(circle at 20% 18%, rgba(247, 178, 103, 0.24), transparent 24%),
      radial-gradient(circle at 78% 20%, rgba(255, 255, 255, 0.08), transparent 16%),
      linear-gradient(145deg, #4f436c 0%, #2b2743 48%, #171b2f 100%)
    `;
  }

  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return `
      radial-gradient(circle at 14% 18%, rgba(80, 140, 222, 0.22), transparent 24%),
      radial-gradient(circle at 84% 22%, rgba(255, 255, 255, 0.06), transparent 18%),
      linear-gradient(145deg, #1d4172 0%, #153055 46%, #0b1a31 100%)
    `;
  }

  if (code === 0 || code === 1) {
    return `
      radial-gradient(circle at 16% 16%, rgba(255, 255, 255, 0.18), transparent 18%),
      radial-gradient(circle at 82% 18%, rgba(111, 174, 216, 0.2), transparent 22%),
      linear-gradient(145deg, #7aaecf 0%, #5e93bf 44%, #355f91 100%)
    `;
  }

  return `
    radial-gradient(circle at 14% 18%, rgba(214, 228, 245, 0.18), transparent 22%),
    radial-gradient(circle at 84% 20%, rgba(120, 146, 176, 0.2), transparent 24%),
    linear-gradient(145deg, #8ea4bc 0%, #6f849d 46%, #4f647d 100%)
  `;
}

function getWeatherLabel(code) {
  if (code === 0) return 'Clear sky';
  if (code === 1 || code === 2 || code === 3) return 'Mostly clear';
  if (code >= 45 && code <= 48) return 'Foggy';
  if (code >= 51 && code <= 67) return 'Rainy';
  if (code >= 71 && code <= 77) return 'Snowy';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Cloudy';
}

function getWeatherIcon(code, windSpeed = 0) {
  if (windSpeed >= 28) return WEATHER_ICONS.windy;
  if (code >= 51 && code <= 67) return WEATHER_ICONS.rainy;
  if (code >= 80 && code <= 82) return WEATHER_ICONS.rainy;
  if (code >= 95) return WEATHER_ICONS.rainy;
  if (code === 0 || code === 1) return WEATHER_ICONS.sunny;
  return WEATHER_ICONS.cloudy;
}

function formatTime(date, timeZone) {
  return new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(date);
}

function formatDate(date, timeZone) {
  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(date);
}

function formatHour(time, timeZone) {
  return new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    hour12: true,
    timeZone,
  }).format(new Date(time));
}

function formatDay(time, timeZone) {
  return new Intl.DateTimeFormat('en', {
    weekday: 'short',
    timeZone,
  }).format(new Date(time));
}

function formatDayLong(time, timeZone) {
  return new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    timeZone,
  }).format(new Date(time));
}

function App() {
  const [weather, setWeather] = useState(null);
  const [location, setLocation] = useState({ name: 'Choose a location', country: 'Search or use current location' });
  const [search, setSearch] = useState('');
  const [citySuggestions, setCitySuggestions] = useState([]);
  const [status, setStatus] = useState('Search for a city or choose to use your current location.');
  const [clock, setClock] = useState(new Date());
  const [hourlyPage, setHourlyPage] = useState(0);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!weather) return;

    const [themeStart, themeEnd] = getWeatherTheme(weather.current.weatherCode, weather.current.wind);
    document.documentElement.style.setProperty('--theme-start', themeStart);
    document.documentElement.style.setProperty('--theme-end', themeEnd);
    document.documentElement.style.setProperty('--card-tint-strong', `${themeStart}cc`);
    document.documentElement.style.setProperty('--card-tint-soft', `${themeEnd}b3`);
    document.documentElement.style.setProperty('--card-border', 'rgba(255, 255, 255, 0.18)');
    document.body.style.background = getWeatherBackground(weather.current.weatherCode, weather.current.wind);
  }, [weather]);

  function updateLocationFromPlace(place, fallbackName = 'Your city', fallbackCountry = 'Current location') {
    return {
      name: place?.name || fallbackName,
      country: place?.country || fallbackCountry,
    };
  }

  async function resolveLocationName(lat, lon, fallbackName, fallbackCountry) {
    try {
      const geocodeRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/reverse?latitude=${lat}&longitude=${lon}&language=en&count=1&format=json`
      );
      if (geocodeRes.ok) {
        const geocode = await geocodeRes.json();
        const place = geocode.results?.[0];
        if (place?.name || place?.country) {
          return updateLocationFromPlace(place, fallbackName, fallbackCountry);
        }
      }
    } catch (geocodeError) {
      console.warn('Open-Meteo location name lookup unavailable:', geocodeError);
    }

    try {
      const reverseRes = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=10&accept-language=en`
      );
      if (reverseRes.ok) {
        const reverseData = await reverseRes.json();
        const address = reverseData.address || {};
        const placeName = address.city || address.town || address.village || address.municipality || address.county;
        const countryName = address.country;
        if (placeName || countryName) {
          return updateLocationFromPlace({ name: placeName, country: countryName }, fallbackName, fallbackCountry);
        }
      }
    } catch (reverseError) {
      console.warn('Fallback location name lookup unavailable:', reverseError);
    }

    return updateLocationFromPlace(null, fallbackName, fallbackCountry);
  }

  function buildHourlyByDay(forecast) {
    const groupedByDay = new Map();

    forecast.hourly.time.forEach((time, index) => {
      const dayKey = time.slice(0, 10);
      const hourLabel = new Date(time).getHours();
      const currentGroup = groupedByDay.get(dayKey) || [];

      currentGroup.push({
        time,
        hour: hourLabel,
        temp: forecast.hourly.temperature_2m[index],
        weatherCode: forecast.hourly.weather_code[index],
        precip: forecast.hourly.precipitation_probability[index],
      });

      groupedByDay.set(dayKey, currentGroup);
    });

    return forecast.daily.time.slice(0, 7).map((dayTime) => {
      const dayEntries = groupedByDay.get(dayTime) || [];
      return {
        dayKey: dayTime,
        hours: Array.from({ length: 24 }, (_, hour) => {
          const matchingHour = dayEntries.find((entry) => entry.hour === hour);
          return matchingHour || {
            time: `${dayTime}T${String(hour).padStart(2, '0')}:00`,
            hour,
            temp: null,
            weatherCode: null,
            precip: null,
          };
        }),
      };
    });
  }

  async function fetchWeather(lat, lon, fallbackName = 'Your city', fallbackCountry = 'Current location', preferredLocation = null, shouldResolveLocation = false) {
    const requestId = ++requestIdRef.current;
    setStatus('Loading weather data...');

    try {
      const weatherRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`
      );
      if (!weatherRes.ok) {
        throw new Error(`Weather request failed with ${weatherRes.status}`);
      }

      const forecast = await weatherRes.json();
      const current = forecast.current;
      const hourlyByDay = buildHourlyByDay(forecast);
      const daily = forecast.daily.time.slice(0, 7).map((time, index) => ({
        time,
        weatherCode: forecast.daily.weather_code[index],
        max: forecast.daily.temperature_2m_max[index],
        min: forecast.daily.temperature_2m_min[index],
        precip: forecast.daily.precipitation_probability_max[index],
      }));

      const weeklyAverage = Math.round(daily.reduce((sum, item) => sum + item.max, 0) / daily.length);
      const weeklyRain = Math.round(daily.reduce((sum, item) => sum + item.precip, 0) / daily.length);

      let resolvedLocation = updateLocationFromPlace(preferredLocation, fallbackName, fallbackCountry);

      if (shouldResolveLocation && !preferredLocation) {
        resolvedLocation = await resolveLocationName(lat, lon, fallbackName, fallbackCountry);
      }

      if (requestIdRef.current !== requestId) return;

      setWeather({
        current: {
          temp: current.temperature_2m,
          feelsLike: current.apparent_temperature,
          humidity: current.relative_humidity_2m,
          wind: current.wind_speed_10m,
          weatherCode: current.weather_code,
        },
        hourlyByDay,
        daily,
        weeklyAverage,
        weeklyRain,
        timeZone: forecast.timezone,
      });
      setHourlyPage(0);
      setSelectedDayIndex(0);
      setLocation(resolvedLocation);
      setStatus('Live weather is ready.');
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      console.error(error);
      setStatus('Unable to load weather right now.');
    }
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setStatus('Current location is unavailable in this browser. Search for a city instead.');
      return;
    }

    setStatus('Requesting your location...');
    navigator.geolocation.getCurrentPosition(
      (position) => fetchWeather(position.coords.latitude, position.coords.longitude, 'Current location', 'Your area', null, true),
      () => {
        setStatus('Location permission was skipped. Search for a city to get started.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
    );
  }

  async function fetchSuggestions(query) {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      setCitySuggestions([]);
      return;
    }

    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmedQuery)}&count=6&language=en&format=json`
      );
      if (!res.ok) {
        throw new Error(`Suggestions request failed with ${res.status}`);
      }

      const data = await res.json();
      const results = data.results || [];
      const options = results.map((item) => ({
        label: formatPlaceLabel(item),
        name: item.name,
        country: item.country,
        latitude: item.latitude,
        longitude: item.longitude,
      }));
      setCitySuggestions(options.length ? options : []);
    } catch (error) {
      console.error(error);
      setCitySuggestions([]);
    }
  }

  function findMatchingSuggestion(query) {
    const normalizedQuery = normalizeSearchValue(query);
    return citySuggestions.find((item) => normalizeSearchValue(item.label) === normalizedQuery);
  }

  async function searchPlace(query) {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=6&language=en&format=json`
    );
    if (!res.ok) {
      throw new Error(`Search request failed with ${res.status}`);
    }

    const data = await res.json();
    const results = data.results || [];
    const exactMatch = results.find((item) => normalizeSearchValue(formatPlaceLabel(item)) === normalizeSearchValue(query));
    return {
      place: exactMatch || results[0] || null,
      options: results.map((item) => ({
        label: formatPlaceLabel(item),
        name: item.name,
        country: item.country,
        latitude: item.latitude,
        longitude: item.longitude,
      })),
    };
  }

  async function performSearch(query) {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) return;
    setStatus('Searching for that place...');

    try {
      const matchedSuggestion = findMatchingSuggestion(trimmedQuery);
      const searchResult = matchedSuggestion && hasCoordinates(matchedSuggestion)
        ? { place: matchedSuggestion, options: citySuggestions }
        : await searchPlace(trimmedQuery);
      const place = searchResult.place;

      if (!place || !hasCoordinates(place)) {
        setCitySuggestions([]);
        setStatus('No matching location found in the weather API.');
        return;
      }

      const nextLocation = updateLocationFromPlace(place, trimmedQuery, 'Unknown');
      const nextLabel = formatPlaceLabel(place) || trimmedQuery;

      setSearch(nextLabel);
      setLocation(nextLocation);
      setCitySuggestions(searchResult.options.length ? searchResult.options : [
        {
          label: nextLabel,
          name: nextLocation.name,
          country: nextLocation.country,
          latitude: place.latitude,
          longitude: place.longitude,
        },
      ]);
      fetchWeather(place.latitude, place.longitude, nextLocation.name, nextLocation.country, nextLocation);
    } catch (error) {
      console.error(error);
      setStatus('Search failed.');
    }
  }

  function handleSearch(event) {
    if (event) event.preventDefault();
    const currentSearch = search.trim();
    if (!currentSearch) return;
    performSearch(currentSearch);
  }

  function handleCityChange(event) {
    const value = event.target.value;
    setSearch(value);
    fetchSuggestions(value);
  }

  function handlePreviousHours() {
    setHourlyPage((currentPage) => Math.max(currentPage - 1, 0));
  }

  function handleNextHours(maxPage) {
    setHourlyPage((currentPage) => Math.min(currentPage + 1, maxPage));
  }

  if (!weather) {
    return h(
      'div',
      { className: 'app-shell' },
      h('div', { className: 'topbar' },
        h('div', { className: 'brand' },
          h('img', { className: 'brand__logo', src: 'istheskybluetoday_logo.png', alt: 'istheSKYBLUEtoday logo' }),
          h('div', null,
            h('p', { className: 'brand__name' }, 'istheSKYBLUEtoday'),
            h('p', { className: 'brand__tag' }, 'Modern local weather')
          )
        )
      ),
      h('section', { className: 'hero hero--loading' },
        h('div', { className: 'hero__content' },
          h('p', { className: 'eyebrow' }, 'Live Forecast'),
          h('h1', null, `${location.name}`),
          h('p', { className: 'hero__description' }, `${location.country}. ${status}`)
        ),
        h('div', { className: 'search-panel' },
          h('div', { className: 'search-panel__header' },
            h('span', { className: 'search-panel__title' }, 'Get started'),
            h('span', { className: 'search-panel__hint' }, 'Privacy first')
          ),
          h('div', { className: 'search-controls' },
            h('button', { className: 'search-button', type: 'button', onClick: handleUseCurrentLocation }, 'Use My Location')
          ),
          h('p', { className: 'search-panel__help' }, 'Location is only used after you choose this button.')
        )
      )
    );
  }

  const theme = getWeatherTheme(weather.current.weatherCode, weather.current.wind);
  const weatherLabel = getWeatherLabel(weather.current.weatherCode);
  const primaryDay = weather.daily[0];
  const todayNarrative = `Feels like ${Math.round(weather.current.feelsLike)}°C with ${weather.current.humidity}% humidity and ${Math.round(weather.current.wind)} km/h winds.`;
  const canSearch = !!search.trim();
  const selectedDay = weather.daily[selectedDayIndex] || weather.daily[0];
  const selectedHourlyDay = weather.hourlyByDay[selectedDayIndex] || weather.hourlyByDay[0];
  const maxHourlyPage = Math.max(Math.ceil(selectedHourlyDay.hours.length / HOURS_PER_PAGE) - 1, 0);
  const visibleHourly = selectedHourlyDay.hours.slice(hourlyPage * HOURS_PER_PAGE, (hourlyPage + 1) * HOURS_PER_PAGE);
  const isTodaySelected = selectedDayIndex === 0;

  return h(
    'div',
    {
      className: 'app-shell',
      style: {
        '--theme-start': theme[0],
        '--theme-end': theme[1],
      },
    },
    h('div', { className: 'topbar' },
      h('div', { className: 'brand' },
        h('img', { className: 'brand__logo', src: 'istheskybluetoday_logo.png', alt: 'istheSKYBLUEtoday logo' }),
        h('div', null,
          h('p', { className: 'brand__name' }, 'istheSKYBLUEtoday'),
          h('p', { className: 'brand__tag' }, 'Designed for everyday checking')
        )
      ),
      h('div', { className: 'topbar__status' },
        h('span', null, status)
      )
    ),
    h('section', { className: 'hero' },
      h('div', { className: 'hero__content' },
        h('p', { className: 'eyebrow' }, 'Current Location'),
        h('h1', null, `${location.name}, ${location.country}`),
        h('p', { className: 'hero__description' }, `Right now it is ${weatherLabel.toLowerCase()} and ${Math.round(weather.current.temp)}°C. ${todayNarrative}`),
        h('div', { className: 'hero__chips' },
          h('span', { className: 'info-chip' }, formatDate(clock, weather.timeZone)),
          h('span', { className: 'info-chip' }, `Rain chance today ${primaryDay?.precip ?? 0}%`),
          h('span', { className: 'info-chip' }, '7-day outlook ready')
        )
      ),
      h('div', { className: 'search-panel' },
        h('div', { className: 'search-panel__header' },
          h('span', { className: 'search-panel__title' }, 'Find a place'),
          h('span', { className: 'search-panel__hint' }, 'Search cities')
        ),
        h('form', { className: 'search-controls', onSubmit: handleSearch },
          h('div', { className: 'search-field' },
            h('label', { htmlFor: 'city-search' }, 'Location'),
            h('input', {
              id: 'city-search',
              className: 'search-input',
              value: search,
              onChange: handleCityChange,
              placeholder: 'Search city, region, or province',
            })
          ),
          h('button', { className: 'search-button', type: 'button', onClick: handleSearch, disabled: !canSearch }, 'View Weather'),
          h('button', { className: 'search-button search-button--secondary', type: 'button', onClick: handleUseCurrentLocation }, 'Use My Location')
        ),
        h('p', { className: 'search-panel__help' }, 'Type a city name to search, or choose your current location only when you want to share it.')
      )
    ),
    h('section', { className: 'overview-grid' },
      h('article', { className: 'spotlight-card' },
        h('div', { className: 'spotlight-card__main' },
          h('div', { className: 'spotlight-card__label' }, 'Now'),
          h('div', { className: 'spotlight-card__temp' }, `${Math.round(weather.current.temp)}°C`),
          h('div', { className: 'spotlight-card__condition' }, weatherLabel),
          h('p', { className: 'spotlight-card__summary' }, todayNarrative)
        ),
        h('img', {
          className: 'spotlight-card__icon',
          src: getWeatherIcon(weather.current.weatherCode, weather.current.wind),
          alt: weatherLabel,
        })
      ),
      h('aside', { className: 'side-panel' },
        h('article', { className: 'status-card status-card--time' },
          h('p', { className: 'eyebrow' }, 'Local Time'),
          h('h2', null, formatTime(clock, weather.timeZone)),
          h('p', null, formatDate(clock, weather.timeZone))
        ),
        h('article', { className: 'metric-card' },
          h('span', { className: 'metric-card__label' }, 'Feels like'),
          h('strong', null, `${Math.round(weather.current.feelsLike)}°C`)
        ),
        h('article', { className: 'metric-card' },
          h('span', { className: 'metric-card__label' }, 'Humidity'),
          h('strong', null, `${weather.current.humidity}%`)
        ),
        h('article', { className: 'metric-card' },
          h('span', { className: 'metric-card__label' }, 'Wind'),
          h('strong', null, `${Math.round(weather.current.wind)} km/h`)
        )
      )
    ),
    h('section', { className: 'forecast-section forecast-section--hourly' },
      h('div', { className: 'section-title' },
        h('div', null,
          h('h3', null, 'Hourly forecast'),
          h('p', null, isTodaySelected ? `Showing today's hourly weather for ${formatDayLong(selectedDay.time, weather.timeZone)}` : `Showing selected day hourly weather for ${formatDayLong(selectedDay.time, weather.timeZone)}`)
        )
      ),
      h('div', { className: 'hourly-carousel' },
        h('button', {
          className: 'hourly-carousel__arrow hourly-carousel__arrow--left',
          type: 'button',
          onClick: handlePreviousHours,
          disabled: hourlyPage === 0,
          'aria-label': 'Previous hourly forecast'
        }, '<'),
        h('div', { className: 'cards-grid cards-grid--hourly' },
          visibleHourly.map((item, index) =>
            h('article', { key: item.time || index, className: 'forecast-card' },
              h('p', { className: 'forecast-card__time' }, formatHour(item.time, weather.timeZone)),
              item.weatherCode === null
                ? h('div', { className: 'forecast-card__empty' }, 'No data')
                : h('img', { src: getWeatherIcon(item.weatherCode), alt: getWeatherLabel(item.weatherCode) }),
              h('strong', null, item.temp === null ? '--' : `${Math.round(item.temp)}°C`),
              h('span', null, item.precip === null ? 'No data available' : `${item.precip}% rain chance`)
            )
          )
        ),
        h('button', {
          className: 'hourly-carousel__arrow hourly-carousel__arrow--right',
          type: 'button',
          onClick: () => handleNextHours(maxHourlyPage),
          disabled: hourlyPage === maxHourlyPage,
          'aria-label': 'Next hourly forecast'
        }, '>')
      ),
      h('div', { className: 'hourly-carousel__dots' },
        Array.from({ length: maxHourlyPage + 1 }, (_, index) =>
          h('button', {
            key: index,
            className: `hourly-carousel__dot${index === hourlyPage ? ' hourly-carousel__dot--active' : ''}`,
            type: 'button',
            onClick: () => setHourlyPage(index),
            'aria-label': `Show hourly forecast slide ${index + 1}`,
          })
        )
      )
    ),
    h('section', { className: 'forecast-section' },
      h('div', { className: 'section-title' },
        h('h3', null, 'Daily forecast'),
        h('p', null, 'Click a day to inspect its forecast')
      ),
      h('div', { className: 'cards-grid' },
        weather.daily.map((item, index) =>
          h('button', {
            key: item.time,
            className: `forecast-card forecast-card--button${index === selectedDayIndex ? ' forecast-card--active' : ''}`,
            type: 'button',
            onClick: () => {
              setSelectedDayIndex(index);
              setHourlyPage(0);
            },
          },
          h('p', { className: 'forecast-card__time' }, formatDay(item.time, weather.timeZone)),
          h('img', { src: getWeatherIcon(item.weatherCode), alt: getWeatherLabel(item.weatherCode) }),
          h('strong', null, `${Math.round(item.max)}° / ${Math.round(item.min)}°`),
          h('span', null, `${item.precip}% rain chance`)
          )
        )
      )
    ),
    h('section', { className: 'forecast-section' },
      h('div', { className: 'section-title' },
        h('h3', null, 'Weekly outlook'),
        h('p', null, 'A quick summary before you head out')
      ),
      h('div', { className: 'weekly-card' },
        h('div', { className: 'weekly-card__copy' },
          h('p', { className: 'eyebrow' }, 'Trend'),
          h('h3', null, 'A polished view of the week ahead'),
          h('p', null, `Average high of ${weather.weeklyAverage}°C with around ${weather.weeklyRain}% rain chance for the next ${weather.daily.length} days.`)
        ),
        h('div', { className: 'weekly-card__stats' },
          h('div', null, h('strong', null, `${weather.weeklyAverage}°C`), h('p', null, 'Average high')),
          h('div', null, h('strong', null, `${weather.weeklyRain}%`), h('p', null, 'Rain chance')),
          h('div', null, h('strong', null, `${weather.daily.length} days`), h('p', null, 'Forecast range'))
        )
      )
    )
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(h(App));
