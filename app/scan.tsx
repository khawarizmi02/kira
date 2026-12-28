// Scan (T9) — photograph a receipt, then confirm what was read off it. In batch
// mode several are photographed first and confirmed one after another.
//
// Nothing here logs an Expense: every receipt ends in the ExpenseForm, and only its
// Save does. Receipts are read in the background while the user keeps shooting.

import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import type { ReceiptDraft } from '../src/ocr/readReceipt';
import { receiptScanner } from '../src/ocr/receiptScanner';
import { ExpenseForm } from '../src/ui/ExpenseForm';
import { GradientBackground } from '../src/ui/GradientBackground';
import { RoundButton } from '../src/ui/RoundButton';
import { formatDraftCheck } from '../src/ui/format';
import { useTheme } from '../src/design/theme';
import { useExpenses } from '../src/store/expenseContext';

/** A photographed receipt, possibly still being read. */
type PendingDraft = Promise<ReceiptDraft>;

export default function ScanScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const [scans, setScans] = useState<readonly PendingDraft[]>([]);
  /** Which receipt is being confirmed; null while still photographing. */
  const [confirming, setConfirming] = useState<number | null>(null);

  const left = scans.length - (confirming ?? 0);
  const scan = confirming === null ? undefined : scans[confirming];

  // Covers every way out — the close button, a swipe, Android's back — since the
  // photos are already gone and unconfirmed receipts would be silently lost.
  usePreventRemove(left > 0, ({ data }) => {
    Alert.alert(
      left === 1 ? 'Discard this receipt?' : `Discard ${left} receipts?`,
      'What hasn’t been saved will be lost.',
      [
        { text: 'Keep going', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => navigation.dispatch(data.action),
        },
      ],
    );
  });

  // Leaving waits for the last receipt to be counted off, or the guard above would
  // ask about discarding what was just saved.
  const finished = confirming !== null && left === 0;
  useEffect(() => {
    if (finished) {
      router.back();
    }
  }, [finished, router]);

  if (finished) {
    return <GradientBackground>{null}</GradientBackground>;
  }

  if (confirming !== null && scan) {
    const next = () => setConfirming(confirming + 1);
    return (
      <ConfirmReceipt
        // Remounted per receipt, so nothing typed for one leaks into the next.
        key={confirming}
        scan={scan}
        position={confirming + 1}
        count={scans.length}
        onSkip={next}
        onSaved={next}
        onClose={() => router.back()}
      />
    );
  }

  return (
    <CaptureReceipts
      count={scans.length}
      onCapture={(captured) => setScans((current) => [...current, captured])}
      onDone={() => setConfirming(0)}
      onClose={() => router.back()}
    />
  );
}

/** The camera: one shot goes straight to confirm; batch keeps shooting until Done. */
function CaptureReceipts({
  count,
  onCapture,
  onDone,
  onClose,
}: {
  count: number;
  onCapture: (scan: PendingDraft) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  const router = useRouter();
  const { today } = useExpenses();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [batch, setBatch] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [failed, setFailed] = useState(false);

  const capture = async () => {
    if (!camera.current || capturing) {
      return;
    }
    setCapturing(true);
    setFailed(false);
    try {
      const photo = await camera.current.takePictureAsync();
      onCapture(receiptScanner.scan(photo.uri, today));
      if (!batch) {
        onDone();
      }
    } catch {
      setFailed(true);
    } finally {
      setCapturing(false);
    }
  };

  const label = {
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.body,
    lineHeight: typography.lineHeight.body,
  };

  if (!permission) {
    // Still asking the OS where things stand.
    return <GradientBackground>{null}</GradientBackground>;
  }

  if (!permission.granted) {
    return (
      <GradientBackground>
        <SafeAreaView style={[styles.fill, { padding: spacing.lg }]}>
          <RoundButton icon="close" label="Close" onPress={onClose} />
          <View style={[styles.centered, { gap: spacing.lg }]}>
            <Ionicons name="camera-outline" size={48} color={colors.textMuted} />
            <Text style={[label, styles.centerText, { color: colors.textPrimary }]}>
              Kira needs the camera to read a receipt. Photos are read on this phone and never
              kept.
            </Text>
            <TextButton
              label={permission.canAskAgain ? 'Allow camera' : 'Open Settings'}
              onPress={() =>
                void (permission.canAskAgain ? requestPermission() : Linking.openSettings())
              }
            />
            <Pressable accessibilityRole="button" onPress={() => router.replace('/quick-add')}>
              <Text style={[label, { color: colors.accent }]}>Enter it manually</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  const canCapture = cameraReady && !capturing;
  return (
    <View style={[styles.fill, styles.cameraBackdrop]}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        onCameraReady={() => setCameraReady(true)}
        onMountError={() => setFailed(true)}
      />
      <SafeAreaView style={[styles.fill, styles.spread, { padding: spacing.lg }]}>
        <View style={styles.row}>
          <RoundButton icon="close" label="Close" onPress={onClose} />
          <View
            style={[
              styles.row,
              {
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs,
                borderRadius: radius.pill,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <Text style={[label, { color: colors.textPrimary }]}>Batch</Text>
            <Switch
              accessibilityLabel="Batch: scan several receipts, then confirm each"
              value={batch}
              // A photo already taken, or being taken, has settled which mode this is.
              disabled={count > 0 || capturing}
              onValueChange={setBatch}
              trackColor={{ true: colors.accent }}
            />
          </View>
        </View>

        <View style={{ gap: spacing.lg }}>
          <Text accessibilityLiveRegion="polite" style={[label, styles.hint]}>
            {failed
              ? 'That didn’t work. Try again.'
              : count > 0
                ? `${count} ${count === 1 ? 'receipt' : 'receipts'} scanned`
                : 'Fit the whole receipt in view'}
          </Text>
          <View style={styles.row}>
            <View style={styles.side} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              accessibilityState={{ disabled: !canCapture }}
              disabled={!canCapture}
              onPress={() => void capture()}
              style={[styles.shutter, { opacity: canCapture ? 1 : 0.5 }]}
            />
            <View style={[styles.side, styles.sideEnd]}>
              {count > 0 && <TextButton label="Confirm" disabled={capturing} onPress={onDone} />}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

/** One receipt's confirm step: the shared form, filled in with what was read. */
function ConfirmReceipt({
  scan,
  position,
  count,
  onSkip,
  onSaved,
  onClose,
}: {
  scan: PendingDraft;
  position: number;
  count: number;
  onSkip: () => void;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { colors, spacing, typography } = useTheme();
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);

  useEffect(() => {
    let cancelled = false;
    void scan.then((read) => {
      if (!cancelled) {
        setDraft(read);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [scan]);

  const caption = {
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.caption,
    lineHeight: typography.lineHeight.caption,
    color: colors.textSecondary,
  };

  if (!draft) {
    return (
      <GradientBackground>
        <SafeAreaView style={[styles.fill, { padding: spacing.lg }]}>
          <RoundButton icon="close" label="Close" onPress={onClose} />
          <View style={[styles.centered, { gap: spacing.md }]}>
            <ActivityIndicator color={colors.accent} />
            <Text style={caption}>Reading receipt…</Text>
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  return (
    <ExpenseForm
      source="ocr"
      initial={draft}
      onClose={onClose}
      onSaved={onSaved}
      banner={
        <View style={[styles.banner, { gap: spacing.xs, marginBottom: spacing.md }]}>
          {count > 1 && (
            <View style={[styles.row, { gap: spacing.md }]}>
              <Text style={caption}>
                Receipt {position} of {count}
              </Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={onSkip}>
                <Text style={[caption, { color: colors.accent }]}>Skip</Text>
              </Pressable>
            </View>
          )}
          <Text style={[caption, styles.centerText]}>{formatDraftCheck(draft)}</Text>
        </View>
      }
    />
  );
}

function TextButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
        borderRadius: radius.pill,
        backgroundColor: colors.accent,
      }}
    >
      <Text
        style={{
          fontFamily: typography.fontFamily.semibold,
          fontSize: typography.size.body,
          color: colors.onAccent,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  spread: { justifyContent: 'space-between' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  banner: { alignItems: 'center' },
  // The live picture is behind these, so they don't follow the theme.
  cameraBackdrop: { backgroundColor: '#000000' },
  hint: {
    textAlign: 'center',
    color: '#FFFFFF',
    textShadowColor: '#000000',
    textShadowRadius: 6,
  },
  shutter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 5,
    borderColor: 'rgba(0, 0, 0, 0.35)',
    backgroundColor: '#FFFFFF',
  },
  side: { flex: 1 },
  sideEnd: { alignItems: 'flex-end' },
});
