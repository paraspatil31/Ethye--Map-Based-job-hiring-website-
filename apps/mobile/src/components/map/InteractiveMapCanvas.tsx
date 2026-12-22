import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import type { JobListItem } from "@workspace/shared";
import type { MapMarkerItem } from "../../services/cluster.service";
import { JobMarker } from "./JobMarker";
import { ClusterMarker } from "./ClusterMarker";
import { tokens } from "../../theme/tokens";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

interface InteractiveMapCanvasProps {
  centerLat: number;
  centerLng: number;
  zoom: number;
  onZoomChange: (newZoom: number) => void;
  markers: MapMarkerItem[];
  selectedJob: JobListItem | null;
  onSelectJob: (job: JobListItem) => void;
  onRecenter: () => void;
}

export function InteractiveMapCanvas({
  centerLat,
  centerLng,
  zoom,
  onZoomChange,
  markers,
  selectedJob,
  onSelectJob,
  onRecenter,
}: InteractiveMapCanvasProps) {
  // Convert lat/lng to normalized relative screen offset
  // Approximate scale degrees per screen width
  const degreesPerScreen = 360 / Math.pow(2, zoom);
  const latSpan = degreesPerScreen * 0.7;
  const lngSpan = degreesPerScreen;

  const minLat = centerLat - latSpan / 2;
  const maxLat = centerLat + latSpan / 2;
  const minLng = centerLng - lngSpan / 2;
  const maxLng = centerLng + lngSpan / 2;

  const getScreenCoordinates = (lat: number, lng: number) => {
    const x = ((lng - minLng) / lngSpan) * SCREEN_WIDTH;
    const y = ((maxLat - lat) / latSpan) * (SCREEN_HEIGHT * 0.7);
    return { x, y };
  };

  const handleZoomIn = () => {
    if (zoom < 18) onZoomChange(zoom + 1);
  };

  const handleZoomOut = () => {
    if (zoom > 9) onZoomChange(zoom - 1);
  };

  return (
    <View style={styles.container}>
      {/* Map Canvas Background Grid */}
      <View style={styles.gridOverlay}>
        <View style={styles.gridLineHorizontal} />
        <View style={[styles.gridLineHorizontal, { top: "50%" }]} />
        <View style={styles.gridLineVertical} />
        <View style={[styles.gridLineVertical, { left: "50%" }]} />
      </View>

      {/* User Center Pulse Marker */}
      <View style={styles.userBeaconContainer}>
        <View style={styles.userBeaconPulse} />
        <View style={styles.userBeaconDot} />
      </View>

      {/* Render Markers */}
      {markers.map((item) => {
        const { x, y } = getScreenCoordinates(
          item.coordinate.lat,
          item.coordinate.lng
        );

        // Discard markers rendered well outside viewport bounds
        if (x < -100 || x > SCREEN_WIDTH + 100 || y < -100 || y > SCREEN_HEIGHT) {
          return null;
        }

        if (item.type === "cluster") {
          return (
            <View
              key={item.id}
              style={[
                styles.markerPositioner,
                { left: x - 24, top: y - 24 },
              ]}
            >
              <ClusterMarker
                count={item.count}
                tier={item.tier}
                onPress={() => onZoomChange(Math.min(17, zoom + 2))}
              />
            </View>
          );
        }

        const isSelected =
          Boolean(selectedJob) &&
          (selectedJob?.id === item.job.id ||
            selectedJob?._id === item.job._id);

        return (
          <View
            key={item.id}
            style={[
              styles.markerPositioner,
              { left: x - 60, top: y - 30 },
              isSelected && { zIndex: 999 },
            ]}
          >
            <JobMarker
              job={item.job}
              isSelected={isSelected}
              onPress={() => onSelectJob(item.job)}
            />
          </View>
        );
      })}

      {/* Map HUD Controls (+, -, Recenter) */}
      <View style={styles.hudControls}>
        <TouchableOpacity
          style={styles.hudButton}
          onPress={handleZoomIn}
          accessibilityRole="button"
          accessibilityLabel="Zoom in"
        >
          <Text style={styles.hudButtonText}>+</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.hudButton}
          onPress={handleZoomOut}
          accessibilityRole="button"
          accessibilityLabel="Zoom out"
        >
          <Text style={styles.hudButtonText}>−</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.hudButton, styles.recenterButton]}
          onPress={onRecenter}
          accessibilityRole="button"
          accessibilityLabel="Recenter map to my location"
        >
          <Text style={styles.recenterIcon}>🎯</Text>
        </TouchableOpacity>
      </View>

      {/* Map Scale / Attribution Badge */}
      <View style={styles.attributionBadge}>
        <Text style={styles.attributionText}>
          📍 Zoom {zoom} • JobNearby Map Engine
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#F1F5F9",
    overflow: "hidden",
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.15,
  },
  gridLineHorizontal: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "25%",
    height: 1,
    backgroundColor: tokens.colors.slate400,
  },
  gridLineVertical: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: "25%",
    width: 1,
    backgroundColor: tokens.colors.slate400,
  },
  userBeaconContainer: {
    position: "absolute",
    left: "50%",
    top: "40%",
    marginLeft: -15,
    marginTop: -15,
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  userBeaconPulse: {
    position: "absolute",
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#3B82F633",
  },
  userBeaconDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#2563EB",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    ...tokens.shadows.sm,
  },
  markerPositioner: {
    position: "absolute",
  },
  hudControls: {
    position: "absolute",
    right: tokens.spacing[4],
    top: tokens.spacing[12],
    gap: tokens.spacing[2],
    zIndex: 100,
  },
  hudButton: {
    width: 42,
    height: 42,
    borderRadius: tokens.radii.lg,
    backgroundColor: tokens.colors.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    alignItems: "center",
    justifyContent: "center",
    ...tokens.shadows.md,
  },
  hudButtonText: {
    fontSize: 22,
    fontWeight: "700",
    color: tokens.colors.foreground,
    lineHeight: 24,
  },
  recenterButton: {
    marginTop: tokens.spacing[2],
    backgroundColor: tokens.colors.primary,
    borderColor: tokens.colors.primary,
  },
  recenterIcon: {
    fontSize: 18,
  },
  attributionBadge: {
    position: "absolute",
    left: tokens.spacing[4],
    top: tokens.spacing[12],
    backgroundColor: "#FFFFFFE6",
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: tokens.spacing[1],
    borderRadius: tokens.radii.full,
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
  },
  attributionText: {
    fontSize: 10,
    fontWeight: "600",
    color: tokens.colors.slate500,
  },
});
