import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Switch,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import { tokens } from "../../theme/tokens";
import { useAuth } from "../../context/AuthContext";
import {
  AlertsService,
  type JobAlert,
  type NotificationItem,
} from "../../services/alerts.service";
import { CreateAlertModal } from "../../components/alerts/CreateAlertModal";

export default function AlertsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { isAuthenticated } = useAuth();

  const [activeTab, setActiveTab] = useState<"alerts" | "inbox">("alerts");
  const [alerts, setAlerts] = useState<JobAlert[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);

  const loadData = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const [alertsData, notifsData] = await Promise.all([
        AlertsService.getJobAlerts(),
        AlertsService.getNotifications(),
      ]);
      setAlerts(alertsData);
      setNotifications(notifsData);
    } catch {
      // Keep existing data on failure
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleToggleAlert = async (alertId: string, currentVal: boolean) => {
    const updatedVal = !currentVal;
    setAlerts((prev) =>
      prev.map((a) =>
        (a.id || a._id) === alertId ? { ...a, isEnabled: updatedVal } : a
      )
    );
    try {
      await AlertsService.updateJobAlert(alertId, { isEnabled: updatedVal });
    } catch {
      // Revert on failure
      setAlerts((prev) =>
        prev.map((a) =>
          (a.id || a._id) === alertId ? { ...a, isEnabled: currentVal } : a
        )
      );
    }
  };

  const handleDeleteAlert = async (alertId: string) => {
    setAlerts((prev) => prev.filter((a) => (a.id || a._id) !== alertId));
    try {
      await AlertsService.deleteJobAlert(alertId);
    } catch {
      // Refresh to restore if delete failed
      loadData();
    }
  };

  const handleMarkRead = async (notifId: string) => {
    setNotifications((prev) =>
      prev.map((n) =>
        (n.id || n._id) === notifId ? { ...n, read: true } : n
      )
    );
    await AlertsService.markNotificationRead(notifId);
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await AlertsService.markAllNotificationsRead();
  };

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <View style={styles.guestIconCircle}>
            <Text style={styles.guestIcon}>🔔</Text>
          </View>
          <Text style={styles.guestTitle}>
            {t("alerts:guestTitle", { defaultValue: "Instant Job Alerts" })}
          </Text>
          <Text style={styles.guestSubtitle}>
            {t("alerts:guestSubtitle", {
              defaultValue:
                "Sign in to get instant mobile notifications whenever new jobs matching your preferred neighbourhood and skills are posted.",
            })}
          </Text>
          <TouchableOpacity
            style={styles.signInButton}
            onPress={() => router.push("/(auth)/login")}
            activeOpacity={0.85}
          >
            <Text style={styles.signInButtonText}>
              {t("auth:signIn", { defaultValue: "Sign In to Enable Alerts" })}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          {t("alerts:title", { defaultValue: "Notifications & Alerts" })}
        </Text>
        {activeTab === "alerts" && alerts.length < 5 ? (
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => setModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Add Job Alert"
          >
            <Text style={styles.addButtonText}>+ Add Alert</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Segmented Control Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tabButton, activeTab === "alerts" && styles.activeTabButton]}
          onPress={() => setActiveTab("alerts")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "alerts" && styles.activeTabText,
            ]}
          >
            Job Alerts ({alerts.length}/5)
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabButton, activeTab === "inbox" && styles.activeTabButton]}
          onPress={() => setActiveTab("inbox")}
        >
          <View style={styles.inboxTabRow}>
            <Text
              style={[
                styles.tabText,
                activeTab === "inbox" && styles.activeTabText,
              ]}
            >
              Inbox
            </Text>
            {unreadCount > 0 ? (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
              </View>
            ) : null}
          </View>
        </TouchableOpacity>
      </View>

      {/* Main Content Feed */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={tokens.colors.primary} />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      ) : activeTab === "alerts" ? (
        alerts.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <Text style={styles.emptyIcon}>📍</Text>
            </View>
            <Text style={styles.emptyTitle}>No Job Alerts Active</Text>
            <Text style={styles.emptySubtitle}>
              Create an alert to get notified via push notifications as soon as jobs are posted in your neighbourhood.
            </Text>
            <TouchableOpacity
              style={styles.primaryActionButton}
              onPress={() => setModalVisible(true)}
            >
              <Text style={styles.primaryActionText}>+ Create Your First Alert</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={alerts}
            keyExtractor={(item) => String(item.id || item._id)}
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={tokens.colors.primary}
              />
            }
            renderItem={({ item }) => {
              const alertId = String(item.id || item._id);
              return (
                <View style={styles.alertCard}>
                  <View style={styles.alertCardHeader}>
                    <View style={styles.alertInfo}>
                      <Text style={styles.alertTitle} numberOfLines={1}>
                        {item.title || "Custom Alert"}
                      </Text>
                      <Text style={styles.alertLocation}>
                        📍 {item.locationName} • Within {item.radiusKm} km
                      </Text>
                    </View>
                    <Switch
                      value={item.isEnabled}
                      onValueChange={() =>
                        handleToggleAlert(alertId, item.isEnabled)
                      }
                      trackColor={{ false: "#CBD5E1", true: "#86EFAC" }}
                      thumbColor={item.isEnabled ? tokens.colors.primary : "#F8FAFC"}
                    />
                  </View>

                  <View style={styles.categoryTags}>
                    {item.categories.map((cat) => (
                      <View key={cat} style={styles.catPill}>
                        <Text style={styles.catPillText}>{cat}</Text>
                      </View>
                    ))}
                    {item.minSalaryMonthly ? (
                      <View style={styles.payPill}>
                        <Text style={styles.payPillText}>
                          ₹{item.minSalaryMonthly.toLocaleString("en-IN")}+ /mo
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={styles.alertCardFooter}>
                    <Text style={styles.alertStatusText}>
                      {item.isEnabled ? "🟢 Active notifications" : "⏸ Paused"}
                    </Text>
                    <TouchableOpacity
                      onPress={() => handleDeleteAlert(alertId)}
                      hitSlop={8}
                    >
                      <Text style={styles.deleteText}>Delete ✕</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }}
          />
        )
      ) : (
        /* Notifications Inbox Feed */
        notifications.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <Text style={styles.emptyIcon}>📬</Text>
            </View>
            <Text style={styles.emptyTitle}>Inbox is empty</Text>
            <Text style={styles.emptySubtitle}>
              You have no new notifications right now. Alerts and application updates will appear here.
            </Text>
          </View>
        ) : (
          <FlatList
            data={notifications}
            keyExtractor={(item) => String(item.id || item._id)}
            contentContainerStyle={styles.listContent}
            ListHeaderComponent={
              unreadCount > 0 ? (
                <TouchableOpacity
                  style={styles.markAllReadRow}
                  onPress={handleMarkAllRead}
                >
                  <Text style={styles.markAllReadText}>✓ Mark all as read</Text>
                </TouchableOpacity>
              ) : null
            }
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={tokens.colors.primary}
              />
            }
            renderItem={({ item }) => {
              const notifId = String(item.id || item._id);
              const isUnread = !item.read;

              return (
                <TouchableOpacity
                  style={[styles.notifCard, isUnread && styles.unreadNotifCard]}
                  onPress={() => {
                    if (isUnread) handleMarkRead(notifId);
                    if (item.data?.jobId) {
                      router.push(`/jobs/${item.data.jobId}`);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <View style={styles.notifHeader}>
                    <Text style={[styles.notifTitle, isUnread && styles.unreadTitle]}>
                      {item.title}
                    </Text>
                    {isUnread ? <View style={styles.blueDot} /> : null}
                  </View>
                  <Text style={styles.notifMessage}>{item.message}</Text>
                  <Text style={styles.notifTime}>
                    {new Date(item.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        )
      )}

      {/* Create Alert Modal */}
      <CreateAlertModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onCreated={(newAlert) => {
          setAlerts((prev) => [newAlert, ...prev]);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.colors.background,
  },
  header: {
    paddingHorizontal: tokens.spacing[5],
    paddingTop: tokens.spacing[4],
    paddingBottom: tokens.spacing[3],
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: tokens.colors.background,
  },
  headerTitle: {
    fontSize: tokens.typography.sizes["2xl"],
    fontWeight: "900",
    color: tokens.colors.ink,
    letterSpacing: -0.5,
  },
  addButton: {
    backgroundColor: tokens.colors.primary,
    paddingHorizontal: tokens.spacing[3.5],
    paddingVertical: tokens.spacing[2],
    borderRadius: tokens.radii.full,
  },
  addButtonText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  tabContainer: {
    flexDirection: "row",
    paddingHorizontal: tokens.spacing[4],
    marginBottom: tokens.spacing[3],
    gap: tokens.spacing[2],
  },
  tabButton: {
    flex: 1,
    paddingVertical: tokens.spacing[2.5],
    alignItems: "center",
    justifyContent: "center",
    borderRadius: tokens.radii.lg,
    backgroundColor: tokens.colors.slate100,
  },
  activeTabButton: {
    backgroundColor: tokens.colors.card,
    borderWidth: 1,
    borderColor: tokens.colors.slate300,
    ...tokens.shadows.sm,
  },
  tabText: {
    fontSize: tokens.typography.sizes.xs,
    fontWeight: "700",
    color: tokens.colors.slate600,
  },
  activeTabText: {
    color: tokens.colors.ink,
    fontWeight: "800",
  },
  inboxTabRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  unreadBadge: {
    backgroundColor: "#EF4444",
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: tokens.radii.full,
  },
  unreadBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  centerContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: tokens.spacing[6],
  },
  loadingText: {
    marginTop: tokens.spacing[3],
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate500,
  },
  guestIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FEF3C7",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[4],
  },
  guestIcon: {
    fontSize: 40,
  },
  guestTitle: {
    fontSize: tokens.typography.sizes.xl,
    fontWeight: "800",
    color: tokens.colors.ink,
    marginBottom: tokens.spacing[2],
    textAlign: "center",
  },
  guestSubtitle: {
    fontSize: tokens.typography.sizes.sm,
    color: tokens.colors.slate600,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: tokens.spacing[6],
  },
  signInButton: {
    backgroundColor: tokens.colors.primary,
    paddingHorizontal: tokens.spacing[6],
    paddingVertical: tokens.spacing[3.5],
    borderRadius: tokens.radii.full,
    ...tokens.shadows.sm,
  },
  signInButtonText: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: tokens.spacing[8],
  },
  emptyIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: tokens.colors.slate100,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: tokens.spacing[4],
  },
  emptyIcon: {
    fontSize: 32,
  },
  emptyTitle: {
    fontSize: tokens.typography.sizes.lg,
    fontWeight: "800",
    color: tokens.colors.ink,
    marginBottom: tokens.spacing[1.5],
  },
  emptySubtitle: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: tokens.spacing[5],
  },
  primaryActionButton: {
    backgroundColor: tokens.colors.primary,
    paddingHorizontal: tokens.spacing[5],
    paddingVertical: tokens.spacing[3],
    borderRadius: tokens.radii.full,
    ...tokens.shadows.sm,
  },
  primaryActionText: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "800",
    color: tokens.colors.ink,
  },
  listContent: {
    paddingHorizontal: tokens.spacing[4],
    paddingBottom: tokens.spacing[6],
  },
  alertCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.xl,
    padding: tokens.spacing[4],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[3],
    ...tokens.shadows.sm,
  },
  alertCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: tokens.spacing[2.5],
  },
  alertInfo: {
    flex: 1,
    marginRight: tokens.spacing[3],
  },
  alertTitle: {
    fontSize: tokens.typography.sizes.base,
    fontWeight: "800",
    color: tokens.colors.foreground,
    marginBottom: 2,
  },
  alertLocation: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "600",
  },
  categoryTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: tokens.spacing[3],
  },
  catPill: {
    backgroundColor: "#F1F5F9",
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: 3,
    borderRadius: tokens.radii.md,
  },
  catPillText: {
    fontSize: 11,
    fontWeight: "600",
    color: tokens.colors.slate700,
  },
  payPill: {
    backgroundColor: "#DCFCE7",
    paddingHorizontal: tokens.spacing[2.5],
    paddingVertical: 3,
    borderRadius: tokens.radii.md,
  },
  payPillText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#16A34A",
  },
  alertCardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: tokens.colors.slate100,
    paddingTop: tokens.spacing[2],
  },
  alertStatusText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "600",
  },
  deleteText: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate500,
    fontWeight: "600",
  },
  markAllReadRow: {
    alignSelf: "flex-end",
    paddingVertical: tokens.spacing[1.5],
    paddingHorizontal: tokens.spacing[2],
    marginBottom: tokens.spacing[2],
  },
  markAllReadText: {
    fontSize: tokens.typography.sizes.xs,
    color: "#2563EB",
    fontWeight: "700",
  },
  notifCard: {
    backgroundColor: tokens.colors.card,
    borderRadius: tokens.radii.lg,
    padding: tokens.spacing[3.5],
    borderWidth: 1,
    borderColor: tokens.colors.slate200,
    marginBottom: tokens.spacing[2],
  },
  unreadNotifCard: {
    backgroundColor: "#F8FAFC",
    borderColor: "#93C5FD",
  },
  notifHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  notifTitle: {
    fontSize: tokens.typography.sizes.sm,
    fontWeight: "700",
    color: tokens.colors.slate700,
    flex: 1,
  },
  unreadTitle: {
    color: tokens.colors.ink,
    fontWeight: "800",
  },
  blueDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#2563EB",
    marginLeft: 6,
  },
  notifMessage: {
    fontSize: tokens.typography.sizes.xs,
    color: tokens.colors.slate600,
    lineHeight: 18,
    marginBottom: 6,
  },
  notifTime: {
    fontSize: 10,
    color: tokens.colors.slate400,
  },
});
