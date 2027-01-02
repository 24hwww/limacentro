import { useEffect, useState } from 'react';
import { CloudRain, CloudSun, Cloud, Sun, Loader2 } from 'lucide-react';

const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast' +
  '?latitude=-12.0464&longitude=-77.0428' +
  '&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m' +
  '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
  '&timezone=America/Lima';

const RAIN_CODES = new Set([
  51, 53, 55, 56, 57,
  61, 63, 65, 66, 67,
  71, 73, 75, 77,
  80, 81, 82,
  85, 86,
  95, 96, 99,
]);

interface OpenMeteoData {
  current: {
    temperature_2m: number;
    precipitation: number;
    weather_code: number;
  };
  daily: {
    precipitation_probability_max: number[];
  };
}

export function LimaStatus() {
  const [now, setNow] = useState(() => new Date());
  const [weather, setWeather] = useState<OpenMeteoData | null>(null);
  const [weatherFailed, setWeatherFailed] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch(OPEN_METEO_URL)
        .then((res) => {
          if (!res.ok) throw new Error('weather');
          return res.json() as Promise<OpenMeteoData>;
        })
        .then((data) => {
          if (!cancelled) {
            setWeather(data);
            setWeatherFailed(false);
          }
        })
        .catch(() => {
          if (!cancelled) setWeatherFailed(true);
        });
    };
    load();
    const id = setInterval(load, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const dateStr = now.toLocaleDateString('es-PE', {
    timeZone: 'America/Lima',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const timeStr = now.toLocaleTimeString('es-PE', {
    timeZone: 'America/Lima',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const rainingNow =
    weather != null &&
    (weather.current.precipitation > 0 ||
      RAIN_CODES.has(weather.current.weather_code));
  const rainProbability = weather?.daily.precipitation_probability_max?.[0];

  let WeatherIcon = Cloud;
  if (weather) {
    if (rainingNow) WeatherIcon = CloudRain;
    else if (weather.current.weather_code <= 1) WeatherIcon = Sun;
    else if (weather.current.weather_code <= 3) WeatherIcon = CloudSun;
  }

  return (
    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-gray-600">
      <div className="min-w-0">
        <p className="font-medium text-gray-800 capitalize truncate" suppressHydrationWarning>
          {dateStr}
        </p>
        <p className="text-gray-500 tabular-nums" suppressHydrationWarning>
          {timeStr}
        </p>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {weather == null && !weatherFailed ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-400" />
        ) : weather ? (
          <>
            <WeatherIcon
              className={`w-4 h-4 ${rainingNow ? 'text-blue-600' : 'text-amber-500'}`}
            />
            <span className="font-semibold text-gray-800">
              {Math.round(weather.current.temperature_2m)}°C
            </span>
            <span className="text-gray-500">
              {rainingNow ? 'Lluvia' : 'Sin lluvia'}
              {rainProbability != null && ` · ${rainProbability}%`}
            </span>
          </>
        ) : (
          <span className="text-gray-400">Clima no disponible</span>
        )}
      </div>
    </div>
  );
}
