import type { StyleSpecification } from 'maplibre-gl';
import { MapStylePreset } from '../types';

export function buildMapStyle(
  preset: MapStylePreset,
  showRoadLabels: boolean
): StyleSpecification {
  if (preset === 'maps-road') {
    return {
      version: 8,
      sources: {
        'voyager-roads': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
            'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
            'https://c.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
          ],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors © CARTO',
        },
      },
      layers: [
        {
          id: 'voyager-base',
          type: 'raster',
          source: 'voyager-roads',
          minzoom: 0,
          maxzoom: 20,
          paint: {
            'raster-fade-duration': 0,
            'raster-resampling': 'linear',
          },
        },
      ],
    };
  }

  if (preset === 'dark-cinema') {
    return {
      version: 8,
      sources: {
        'dark-matter': {
          type: 'raster',
          tiles: [
            'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
            'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
          ],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors © CARTO',
        },
      },
      layers: [
        {
          id: 'dark-base',
          type: 'raster',
          source: 'dark-matter',
          minzoom: 0,
          maxzoom: 20,
          paint: {
            'raster-fade-duration': 0,
            'raster-resampling': 'linear',
          },
        },
      ],
    };
  }

  // Satellite Imagery + Optional Hybrid Roads, Highway Shields & Town Names (Google Earth look)
  const sources: StyleSpecification['sources'] = {
    'esri-satellite': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
    },
  };

  const layers: StyleSpecification['layers'] = [
    {
      id: 'esri-satellite-layer',
      type: 'raster',
      source: 'esri-satellite',
      minzoom: 0,
      maxzoom: 20,
      paint: {
        'raster-saturation': 0.08,
        'raster-contrast': 0.06,
        'raster-fade-duration': 0,
        'raster-resampling': 'linear',
      },
    },
  ];

  if (preset === 'earth-hybrid' && showRoadLabels) {
    sources['esri-transportation'] = {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
    };
    sources['esri-places'] = {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
    };

    layers.push(
      {
        id: 'esri-transportation-layer',
        type: 'raster',
        source: 'esri-transportation',
        minzoom: 0,
        maxzoom: 20,
        paint: {
          'raster-opacity': 0.94,
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      },
      {
        id: 'esri-places-layer',
        type: 'raster',
        source: 'esri-places',
        minzoom: 0,
        maxzoom: 20,
        paint: {
          'raster-opacity': 0.96,
          'raster-fade-duration': 0,
          'raster-resampling': 'linear',
        },
      }
    );
  }

  return {
    version: 8,
    sources,
    layers,
  };
}
