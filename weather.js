document.addEventListener("DOMContentLoaded", () => {
    const weatherForm = document.getElementById("weatherForm");
    const cityInput = document.getElementById("cityInput");
    const daysInput = document.getElementById("daysInput");
    const weatherStatus = document.getElementById("weatherStatus");
    const weatherLocation = document.getElementById("weatherLocation");
    const forecastResults = document.getElementById("forecastResults");

    const OPEN_WEATHER_API_KEY = window.OPENWEATHER_API_KEY || "8b57a921126c0a8d4a5fe40c3232270e";
    const OPEN_WEATHER_GEOCODING_URL = "https://api.openweathermap.org/geo/1.0/direct";
    const OPEN_WEATHER_FORECAST_URL = "https://api.openweathermap.org/data/2.5/forecast";
    const MAX_FORECAST_DAYS = 5;

    function hasApiKey() {
        return OPEN_WEATHER_API_KEY && OPEN_WEATHER_API_KEY !== "YOUR_OPENWEATHERMAP_API_KEY";
    }

    function setStatus(message, type = "info") {
        weatherStatus.textContent = message;
        weatherStatus.className = `weather-status mt-4 weather-status-${type}`;
    }

    function titleCase(text) {
        return text.replace(/\b\w/g, (letter) => letter.toUpperCase());
    }

    function getShiftedDate(unixSeconds, timezoneOffsetSeconds) {
        return new Date((unixSeconds + timezoneOffsetSeconds) * 1000);
    }

    function getLocalDateKey(unixSeconds, timezoneOffsetSeconds) {
        return getShiftedDate(unixSeconds, timezoneOffsetSeconds).toISOString().slice(0, 10);
    }

    function getLocalHour(unixSeconds, timezoneOffsetSeconds) {
        return getShiftedDate(unixSeconds, timezoneOffsetSeconds).getUTCHours();
    }

    function formatDate(dateKey) {
        return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            timeZone: "UTC"
        });
    }

    function clearForecast() {
        forecastResults.innerHTML = "";
        weatherLocation.innerHTML = "";
    }

    function buildDailyForecast(forecastList, timezoneOffsetSeconds, days) {
        const groupedForecast = new Map();

        forecastList.forEach((item) => {
            const dateKey = getLocalDateKey(item.dt, timezoneOffsetSeconds);
            const hour = getLocalHour(item.dt, timezoneOffsetSeconds);
            const distanceFromMidday = Math.abs(hour - 12);

            if (!groupedForecast.has(dateKey)) {
                groupedForecast.set(dateKey, {
                    dateKey,
                    maxTemp: -Infinity,
                    minTemp: Infinity,
                    maxRainChance: 0,
                    representativeEntry: item,
                    representativeDistance: distanceFromMidday
                });
            }

            const dayForecast = groupedForecast.get(dateKey);

            dayForecast.maxTemp = Math.max(dayForecast.maxTemp, item.main.temp_max);
            dayForecast.minTemp = Math.min(dayForecast.minTemp, item.main.temp_min);
            dayForecast.maxRainChance = Math.max(dayForecast.maxRainChance, (item.pop || 0) * 100);

            if (distanceFromMidday < dayForecast.representativeDistance) {
                dayForecast.representativeEntry = item;
                dayForecast.representativeDistance = distanceFromMidday;
            }
        });

        return Array.from(groupedForecast.values()).slice(0, days).map((dayForecast) => ({
            date: dayForecast.dateKey,
            condition: titleCase(dayForecast.representativeEntry.weather?.[0]?.description || "Unavailable"),
            maxTemp: Math.round(dayForecast.maxTemp),
            minTemp: Math.round(dayForecast.minTemp),
            rainChance: Math.round(dayForecast.maxRainChance)
        }));
    }

    function renderForecast(locationName, dailyForecast) {
        weatherLocation.innerHTML = `
            <h4 class="mb-0">${locationName}</h4>
            <p class="mb-0 text-light">Daily forecast for the next ${dailyForecast.length} day(s)</p>
        `;

        forecastResults.innerHTML = dailyForecast.map((dayForecast) => `
            <div class="col-md-6 col-lg-4">
                <article class="forecast-card h-100 p-3 rounded-4">
                    <h5>${formatDate(dayForecast.date)}</h5>
                    <p><strong>Condition:</strong> ${dayForecast.condition}</p>
                    <p><strong>High:</strong> ${dayForecast.maxTemp} degrees C</p>
                    <p><strong>Low:</strong> ${dayForecast.minTemp} degrees C</p>
                    <p><strong>Rain Chance:</strong> ${dayForecast.rainChance}%</p>
                </article>
            </div>
        `).join("");
    }

    async function fetchJson(url, invalidKeyMessage) {
        const response = await fetch(url);

        if (response.status === 401) {
            throw new Error(invalidKeyMessage);
        }

        if (!response.ok) {
            throw new Error("Unable to fetch weather data right now.");
        }

        return response.json();
    }

    async function getCoordinates(city) {
        const url = `${OPEN_WEATHER_GEOCODING_URL}?q=${encodeURIComponent(city)}&limit=1&appid=${encodeURIComponent(OPEN_WEATHER_API_KEY)}`;
        const locations = await fetchJson(url, "Your OpenWeatherMap API key is missing or invalid.");

        if (!Array.isArray(locations) || locations.length === 0) {
            throw new Error("City not found. Try a different name.");
        }

        return locations[0];
    }

    async function getForecast(latitude, longitude) {
        const url = `${OPEN_WEATHER_FORECAST_URL}?lat=${latitude}&lon=${longitude}&appid=${encodeURIComponent(OPEN_WEATHER_API_KEY)}&units=metric`;
        return fetchJson(url, "Your OpenWeatherMap API key is missing or invalid.");
    }

    async function loadForecast(city, days) {
        clearForecast();

        if (!hasApiKey()) {
            setStatus("Add your OpenWeatherMap API key in weather.js or set window.OPENWEATHER_API_KEY before loading the script.", "error");
            return;
        }

        setStatus("Loading forecast...", "info");

        try {
            const selectedDays = Math.max(1, Math.min(MAX_FORECAST_DAYS, Number(days) || 1));
            daysInput.value = String(selectedDays);

            const location = await getCoordinates(city);
            const forecast = await getForecast(location.lat, location.lon);
            const locationLabel = [location.name, location.state, location.country].filter(Boolean).join(", ");
            const dailyForecast = buildDailyForecast(forecast.list || [], forecast.city?.timezone || 0, selectedDays);

            if (dailyForecast.length === 0) {
                throw new Error("No forecast data is available for that location.");
            }

            renderForecast(locationLabel, dailyForecast);
            setStatus(`Forecast loaded for ${locationLabel}.`, "success");
        } catch (error) {
            clearForecast();
            setStatus(error.message, "error");
        }
    }

    weatherForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const city = cityInput.value.trim();
        const days = daysInput.value;

        if (!city) {
            clearForecast();
            setStatus("Please enter a city name.", "error");
            cityInput.focus();
            return;
        }

        loadForecast(city, days);
    });

    loadForecast(cityInput.value, daysInput.value);
});
