import React, { useState } from "react";
import { View, StyleSheet } from "react-native";
import { useLocation } from "../../hooks/useLocation";
import { useNearbyJobs } from "../../hooks/useNearbyJobs";
import { InteractiveMapCanvas } from "../../components/map/InteractiveMapCanvas";
import { BottomSheetFeed } from "../../components/sheet/BottomSheetFeed";
import type { JobListItem } from "@workspace/shared";

export default function ExploreScreen() {
  const { location, requestGpsLocation } = useLocation();

  const [radiusKm, setRadiusKm] = useState(10);
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  const {
    jobs,
    markers,
    isLoading,
    selectedJob,
    setSelectedJob,
    zoom,
    setZoom,
  } = useNearbyJobs({
    lat: location.lat,
    lng: location.lng,
    radiusKm,
    category: selectedCategory,
    q: searchQuery,
  });

  const handleSelectJob = (job: JobListItem) => {
    setSelectedJob(job);
  };

  return (
    <View style={styles.container}>
      {/* Interactive Map Canvas */}
      <InteractiveMapCanvas
        centerLat={location.lat}
        centerLng={location.lng}
        zoom={zoom}
        onZoomChange={setZoom}
        markers={markers}
        selectedJob={selectedJob}
        onSelectJob={handleSelectJob}
        onRecenter={requestGpsLocation}
      />

      {/* 3-Snap Bottom Sheet Feed */}
      <BottomSheetFeed
        jobs={jobs}
        isLoading={isLoading}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        selectedJob={selectedJob}
        onSelectJob={handleSelectJob}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        radiusKm={radiusKm}
        onRadiusChange={setRadiusKm}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8F8F8",
  },
});
