import React from 'react';
import { View } from 'react-native';

const GOOGLE_MAPS_WEB_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY || '';

function mapDocument(apiKey, providers, userLocation) {
  const locations = providers
    .filter(provider =>
      provider.latitude != null &&
      provider.longitude != null &&
      Number.isFinite(Number(provider.latitude)) &&
      Number.isFinite(Number(provider.longitude)))
    .map(provider => ({
      latitude: Number(provider.latitude),
      longitude: Number(provider.longitude),
      title: provider.business_name,
      address: provider.address,
      category: String(provider.category).replace('_', ' ')
    }));
  const mapData = JSON.stringify({
    locations,
    userLocation: userLocation || null
  }).replace(/</g, '\\u003c');

  const directionsBase = 'https://www.google.com/maps/dir/?api=1&destination=';
  const trafficUrl = 'https://www.google.com/maps/@-1.286389,36.817223,12z/data=!5m1!1e1';
  if (!apiKey) {
    return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
    <style>
      html, body, #map { width: 100%; height: 100%; margin: 0; }
      #traffic {
        position: absolute; z-index: 1000; top: 12px; right: 12px;
        padding: 9px 12px; border-radius: 8px; background: white;
        color: #0F766E; font: bold 13px Arial, sans-serif; text-decoration: none;
        box-shadow: 0 1px 5px #0003;
      }
    </style>
  </head>
  <body>
    <div id="map"></div>
    <div id="map-status">Loading service map…</div>
    <a id="traffic" href="${trafficUrl}" target="_blank" rel="noopener">Live traffic</a>
    <script>
      const mapData = ${mapData};
      function initMap() {
        const center = mapData.userLocation || mapData.locations[0] ||
          { latitude: -1.286389, longitude: 36.817223 };
        const map = L.map('map').setView([center.latitude, center.longitude], 12);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);
        const bounds = [];
        mapData.locations.forEach(function (location) {
          const point = [location.latitude, location.longitude];
          const popup = document.createElement('div');
          const title = document.createElement('strong');
          title.textContent = location.title;
          const address = document.createElement('div');
          address.textContent = location.category + (location.address ? ' · ' + location.address : '');
          const directions = document.createElement('a');
          directions.href = '${directionsBase}' + encodeURIComponent(location.latitude + ',' + location.longitude);
          directions.target = '_blank';
          directions.rel = 'noopener';
          directions.textContent = 'Get directions';
          popup.append(title, address, directions);
          L.marker(point).addTo(map).bindPopup(popup);
          bounds.push(point);
        });
        if (mapData.userLocation) {
          const point = [mapData.userLocation.latitude, mapData.userLocation.longitude];
          L.marker(point).addTo(map).bindPopup('Your location');
          bounds.push(point);
        }
        if (bounds.length > 1) map.fitBounds(bounds, { padding: [32, 32] });
        document.getElementById('map-status').style.display = 'none';
      }
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      script.onload = function () {
        try {
          initMap();
        } catch (error) {
          document.getElementById('map-status').textContent = 'Could not load the service map. Check your internet connection.';
        }
      };
      script.onerror = function () {
        document.getElementById('map-status').textContent = 'Could not load the service map. Check your internet connection.';
      };
      document.head.appendChild(script);
    </script>
  </body>
</html>`;
  }

  return `<!doctype html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
      html, body, #map { width: 100%; height: 100%; margin: 0; }
      #status {
        position: absolute; z-index: 1; top: 12px; left: 12px; right: 12px;
        padding: 10px 12px; border-radius: 8px; background: white;
        color: #263238; font: 14px Arial, sans-serif; box-shadow: 0 1px 5px #0003;
      }
      #map-status {
        position: absolute; z-index: 1000; bottom: 12px; left: 12px;
        padding: 8px 10px; border-radius: 8px; background: white;
        color: #263238; font: 12px Arial, sans-serif;
      }
      #traffic {
        position: absolute; z-index: 1; top: 64px; right: 12px;
        padding: 9px 12px; border-radius: 8px; background: white;
        color: #0F766E; font: bold 13px Arial, sans-serif; text-decoration: none;
        box-shadow: 0 1px 5px #0003;
      }
    </style>
  </head>
  <body>
    <div id="status">Loading nearby service locations…</div>
    <div id="map"></div>
    <a id="traffic" href="${trafficUrl}" target="_blank" rel="noopener">Live traffic</a>
    <script>
      const mapData = ${mapData};
      function initMap() {
        try {
          const center = mapData.userLocation || mapData.locations[0] || { latitude: -1.286389, longitude: 36.817223 };
          const map = new google.maps.Map(document.getElementById('map'), {
            center: { lat: center.latitude, lng: center.longitude },
            zoom: 12,
            streetViewControl: false,
            mapTypeControl: false,
            fullscreenControl: true
          });
          const bounds = new google.maps.LatLngBounds();
          let markerCount = 0;
          mapData.locations.forEach(function (location) {
            const position = { lat: location.latitude, lng: location.longitude };
            const marker = new google.maps.Marker({ map, position, title: location.title });
            const holder = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = location.title;
            const category = document.createElement('div');
            category.textContent = location.category + (location.address ? ' · ' + location.address : '');
            const directions = document.createElement('a');
            directions.href = '${directionsBase}' + encodeURIComponent(location.latitude + ',' + location.longitude);
            directions.target = '_blank';
            directions.rel = 'noopener';
            directions.textContent = 'Get directions';
            holder.append(title, category, directions);
            const info = new google.maps.InfoWindow({ content: holder });
            marker.addListener('click', function () { info.open({ map, anchor: marker }); });
            bounds.extend(position);
            markerCount += 1;
          });
          if (mapData.userLocation) {
            const position = {
              lat: mapData.userLocation.latitude,
              lng: mapData.userLocation.longitude
            };
            new google.maps.Marker({
              map,
              position,
              title: 'Your location',
              icon: {
                path: google.maps.SymbolPath.CIRCLE,
                scale: 8,
                fillColor: '#1677FF',
                fillOpacity: 1,
                strokeColor: '#FFFFFF',
                strokeWeight: 2
              }
            });
            bounds.extend(position);
            markerCount += 1;
          }
          if (markerCount > 1) map.fitBounds(bounds, 48);
          document.getElementById('status').style.display = 'none';
        } catch (error) {
          showMapError();
        }
      }
      function showMapError() {
        document.getElementById('status').textContent =
          'Google Maps could not load. Check the API key, billing, enabled APIs, and website restrictions.';
      }
      window.setTimeout(function () {
        if (!window.google || !window.google.maps) showMapError();
      }, 15000);
    </script>
    <script async defer src="https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=initMap"></script>
  </body>
</html>`;
}

export default function ProviderMap({ providers, userLocation }) {
  return <View style={styles.mapFrame}>
    {React.createElement('iframe', {
      title: 'Nearby My Paushe service locations',
      srcDoc: mapDocument(GOOGLE_MAPS_WEB_KEY, providers, userLocation),
      style: { width: '100%', height: '100%', border: 0 },
      allowFullScreen: true,
      referrerPolicy: 'no-referrer-when-downgrade'
    })}
  </View>;
}

const styles = {
  mapFrame: {
    width: '100%',
    height: 360,
    overflow: 'hidden',
    borderRadius: 14,
    marginTop: 14,
    marginBottom: 14,
    backgroundColor: '#E8EDF3'
  },
};
