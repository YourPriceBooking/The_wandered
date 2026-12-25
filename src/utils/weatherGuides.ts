// Only these editorial stops have a corresponding article.
export const weatherGuides = [
  {
    stop: 'big-meadows',
    article: '/usa/richmond-to-chicago-road-trip',
    forecast: '/travel-resources?stop=big-meadows#global-weather',
    label: 'Richmond to Chicago guide',
  },
  {
    stop: 'mount-royal',
    article: '/canada/48-hours-in-montreal-without-a-car',
    forecast: '/travel-resources?stop=mount-royal#global-weather',
    label: 'Montréal weekend guide',
  },
] as const;
