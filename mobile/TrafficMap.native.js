import React from 'react';
import { Alert, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';

const googleMapsKeyConfigured = Platform.select({
  android: Boolean(Constants.expoConfig?.extra?.googleMapsAndroidConfigured),
  ios: Boolean(Constants.expoConfig?.extra?.googleMapsIosConfigured),
  default: false
});

const NAIROBI_REGION = {
  latitude: -1.286389,
  longitude: 36.817223,
  latitudeDelta: 0.5,
  longitudeDelta: 0.5
};

async function openTrafficMap() {
  try {
    await Linking.openURL('https://www.google.com/maps/@-1.286389,36.817223,12z/data=!5m1!1e1');
  } catch (error) {
    Alert.alert('Could not open traffic map', error.message);
  }
}

export default function TrafficMap() {
  if (Platform.OS === 'android' && !googleMapsKeyConfigured) {
    return <View accessibilityRole="alert" style={styles.message}>
      <Text style={styles.messageText}>The in-app traffic layer needs an Android Maps key. Open Google Maps for current Nairobi traffic updates.</Text>
      <TouchableOpacity
        accessibilityRole="link"
        onPress={openTrafficMap}
        style={styles.linkButton}>
        <Text style={styles.linkText}>Open live traffic map</Text>
      </TouchableOpacity>
    </View>;
  }

  return <MapView
    accessibilityLabel="Live traffic map centered on Nairobi"
    style={styles.map}
    provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
    initialRegion={NAIROBI_REGION}
    showsTraffic
    showsCompass
    showsUserLocation={false}
  />;
}

const styles = StyleSheet.create({
  map: {
    width: '100%',
    height: 500,
    borderRadius: 14,
    marginTop: 14,
    overflow: 'hidden'
  },
  message: {
    minHeight: 140,
    justifyContent: 'center',
    padding: 18,
    borderRadius: 14,
    marginTop: 14,
    backgroundColor: '#E7F3F1'
  },
  messageText: { color: '#122033', fontSize: 13, lineHeight: 20 },
  linkButton: { alignSelf: 'flex-start', marginTop: 12, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#0F766E', borderRadius: 9 },
  linkText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' }
});
