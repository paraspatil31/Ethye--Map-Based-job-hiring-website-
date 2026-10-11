import { request } from "./client.js";

export interface GeoSearchResult {
  lat: number;
  lng: number;
  displayName: string;
}

export interface ReverseGeoResult {
  displayName: string;
  city?: string;
}

export const geoApi = {
  search: (query: string): Promise<{ results: GeoSearchResult[] }> => {
    return request<{ results: GeoSearchResult[] }>(
      `/geo/search?q=${encodeURIComponent(query)}`
    );
  },

  reverse: (lat: number, lng: number): Promise<ReverseGeoResult> => {
    return request<ReverseGeoResult>(
      `/geo/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
    );
  },
};
