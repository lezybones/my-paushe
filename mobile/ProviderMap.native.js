import React from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';

const googleMapsKeyConfigured = Platform.select({
  android: Boolean(Constants.expoConfig?.extra?.googleMapsAndroidConfigured),
  ios: Boolean(Constants.expoConfig?.extra?.googleMapsIosConfigured),
  default: false
});

const NAIROBI = { latitude: -1.286389, longitude: 36.817223 };

async function openServicesMap() {
  try {
    await Linking.openURL('https://www.google.com/maps/search/?api=1&query=services');
  } catch (error) {
    Alert.alert('Could not open map', error.message);
  }
}

export default function ProviderMap({ providers, userLocation, onProviderPress }) {
  if (Platform.OS === 'android' && !googleMapsKeyConfigured) {
    return <View accessibilityRole="alert" style={styles.message}>
      <Text style={styles.messageText}>The in-app map needs an Android Maps key. You can still browse providers and open directions in Google Maps.</Text>
      <TouchableOpacity
        accessibilityRole="link"
        onPress={openServicesMap}
        style={styles.linkButton}>
        <Text style={styles.linkText}>Open services map</Text>
      </TouchableOpacity>
    </View>;
  }

  const firstProvider = providers.find(provider =>
    provider.latitude != null &&
    provider.longitude != null &&
    Number.isFinite(Number(provider.latitude)) &&
    Number.isFinite(Number(provider.longitude)));
  const initialCenter = userLocation || (firstProvider
    ? { latitude: Number(firstProvider.latitude), longitude: Number(firstProvider.longitude) }
    : NAIROBI);

  return <MapView
    accessibilityLabel="Nearby My Paushe service locations"
    style={styles.map}
    provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
    initialRegion={{ ...initialCenter, latitudeDelta: 0.12, longitudeDelta: 0.12 }}
    showsCompass>
    {userLocation && <Marker coordinate={userLocation} title="Your location" pinColor="#1677FF" />}
    {providers.map(provider => {
      if (provider.latitude == null || provider.longitude == null) return null;
      const latitude = Number(provider.latitude);
      const longitude = Number(provider.longitude);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
      return <Marker
        key={String(provider.id)}
        coordinate={{ latitude, longitude }}
        title={provider.business_name}
        description={`${provider.category.replace('_', ' ')} · ${provider.address}`}
        onCalloutPress={() => onProviderPress?.(provider)}
      />;
    })}
  </MapView>;
}

const styles = StyleSheet.create({
  map: {
    width: '100%',
    height: 360,
    borderRadius: 14,
    marginTop: 14,
    marginBottom: 14,
    overflow: 'hidden'
  },
  message: {
    minHeight: 100,
    justifyContent: 'center',
    padding: 18,
    borderRadius: 14,
    marginTop: 14,
    marginBottom: 14,
    backgroundColor: '#E7F3F1'
  },
  messageText: { color: '#122033', fontSize: 13, lineHeight: 20 },
  linkButton: { alignSelf: 'flex-start', marginTop: 12, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#0F766E', borderRadius: 9 },
  linkText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' }
});
