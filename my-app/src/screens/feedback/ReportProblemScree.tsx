import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Toast, ToastType } from '../../components/Toast';
import { useAuth } from '../../context/AuthContext';
import { FeedbackType, sendFeedback } from '../../services/FeedbackApi';
import { colors } from '../../styles/theme';
import styles from './ReportProblemScreen.styles';

export function ReportProblemScreen() {
  const { accessToken, user } = useAuth();
  const [type, setType] = useState<FeedbackType>('problem_report');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<ToastType>('success');

  const showToast = useCallback((msg: string, t: ToastType) => {
    setToastMessage(msg);
    setToastType(t);
    setToastVisible(true);
  }, []);

  const handleSubmit = useCallback(async () => {
    if (!accessToken) {
      showToast('Connectez-vous pour envoyer un message.', 'error');
      return;
    }
    const trimmed = message.trim();
    if (!trimmed) {
      showToast('Saisissez un message.', 'error');
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    try {
      await sendFeedback({ type, message: trimmed }, accessToken);
      setMessage('');
      showToast('Message envoyé aux admins.', 'success');
    } catch (e) {
      showToast((e as Error).message || 'Échec de l’envoi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [accessToken, message, type, showToast]);

  const canSubmit = message.trim().length > 0 && !loading;
  const agentLabel = user
    ? [user.first_name, user.last_name].filter(Boolean).join(' ') || user.username
    : null;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Ionicons name="document-text-outline" size={28} color={colors.primary} />
            </View>
            <Text style={styles.title}>Report</Text>
            <Text style={styles.subtitle}>
              Signalez un problème ou envoyez un retour aux administrateurs.
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>Type de message</Text>
            <View style={styles.typeRow}>
              <TouchableOpacity
                style={[styles.typeBtn, type === 'problem_report' && styles.typeBtnProblem]}
                onPress={() => setType('problem_report')}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="warning-outline"
                  size={20}
                  color={type === 'problem_report' ? colors.textLight : colors.danger}
                />
                <Text
                  style={[
                    styles.typeBtnText,
                    type === 'problem_report' && styles.typeBtnTextSelected,
                  ]}
                >
                  Problème
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.typeBtn, type === 'simple_feedback' && styles.typeBtnFeedback]}
                onPress={() => setType('simple_feedback')}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={20}
                  color={type === 'simple_feedback' ? colors.textLight : colors.info}
                />
                <Text
                  style={[
                    styles.typeBtnText,
                    type === 'simple_feedback' && styles.typeBtnTextSelected,
                  ]}
                >
                  Feedback
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.label}>Message</Text>
            <TextInput
              style={styles.input}
              value={message}
              onChangeText={setMessage}
              placeholder="Décrivez le problème ou votre feedback…"
              placeholderTextColor={colors.textTertiary}
              multiline
              textAlignVertical="top"
              editable={!loading}
            />

            <TouchableOpacity
              style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
              onPress={handleSubmit}
              disabled={!canSubmit}
              activeOpacity={0.8}
            >
              {loading ? (
                <ActivityIndicator size="small" color={colors.textLight} />
              ) : (
                <>
                  <Ionicons name="send" size={18} color={colors.textLight} />
                  <Text style={styles.submitBtnText}>Envoyer</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Toast
        visible={toastVisible}
        message={toastMessage}
        type={toastType}
        onDismiss={() => setToastVisible(false)}
      />
    </SafeAreaView>
  );
}
