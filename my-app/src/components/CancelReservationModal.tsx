// my-app/src/components/CancelReservationModal.tsx
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { colors } from '../styles/theme';

export type CancelReservationModalProps = {
  visible: boolean;
  isSubmitting?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  reasons?: string[];
};

const DEFAULT_REASONS = [
  'Client a annulé',
  'Client non joignable',
  'Client absent',
  'Erreur de réservation',
  'Autre',
];

export const CancelReservationModal: React.FC<CancelReservationModalProps> = ({
  visible,
  isSubmitting = false,
  onClose,
  onConfirm,
  reasons = DEFAULT_REASONS,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>(reasons[0] ?? '');
  const [customReason, setCustomReason] = useState<string>('');

  useEffect(() => {
    if (visible && reasons.length > 0) {
      setSelectedReason(reasons[0]);
      setCustomReason('');
    }
  }, [visible, reasons]);

  const handleConfirm = () => {
    if (!selectedReason) return;
    const finalReason =
      selectedReason === 'Autre'
        ? (customReason.trim() || 'Autre')
        : selectedReason;
    onConfirm(finalReason);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.4)',
          padding: 20,
        }}
      >
        <KeyboardAvoidingView
          style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={80}
        >
          <View
            style={{
              width: '100%',
              maxWidth: 400,
              backgroundColor: colors.card,
              borderRadius: 16,
              padding: 16,
            }}
          >
            <Text
              style={{
                fontSize: 16,
                fontWeight: '700',
                color: colors.textPrimary,
                marginBottom: 12,
              }}
            >
              Raison de l&apos;annulation
            </Text>

            <ScrollView
              style={{ maxHeight: 260 }}
              keyboardShouldPersistTaps="handled"
            >
              {reasons.map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    paddingVertical: 10,
                  }}
                  activeOpacity={0.7}
                  onPress={() => setSelectedReason(reason)}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      borderWidth: 2,
                      borderColor:
                        selectedReason === reason ? colors.primary : colors.borderDark,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: 12,
                    }}
                  >
                    {selectedReason === reason ? (
                      <View
                        style={{
                          width: 11,
                          height: 11,
                          borderRadius: 5.5,
                          backgroundColor: colors.primary,
                        }}
                      />
                    ) : null}
                  </View>
                  <Text
                    style={{
                      flex: 1,
                      fontSize: 14,
                      color: colors.textPrimary,
                    }}
                  >
                    {reason}
                  </Text>
                </TouchableOpacity>
              ))}

              {selectedReason === 'Autre' && (
                <TextInput
                  style={{
                    marginTop: 8,
                    borderWidth: 1,
                    borderColor: colors.border,
                    borderRadius: 8,
                    paddingHorizontal: 10,
                    paddingVertical: 10,
                    fontSize: 14,
                    color: colors.textPrimary,
                    minHeight: 80,
                    textAlignVertical: 'top',
                  }}
                  placeholder="Préciser la raison"
                  placeholderTextColor={colors.textTertiary}
                  value={customReason}
                  onChangeText={setCustomReason}
                  editable={!isSubmitting}
                  multiline
                  returnKeyType="done"
                  blurOnSubmit
                />
              )}
            </ScrollView>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                marginTop: 16,
                gap: 8,
              }}
            >
              <TouchableOpacity
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.card,
                }}
                onPress={onClose}
                disabled={isSubmitting}
                activeOpacity={0.7}
              >
                <Text
                  style={{
                    color: colors.textPrimary,
                    fontSize: 14,
                    fontWeight: '500',
                  }}
                >
                  Fermer
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: colors.danger,
                  backgroundColor: colors.danger,
                }}
                onPress={handleConfirm}
                disabled={isSubmitting}
                activeOpacity={0.7}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={colors.textLight} />
                ) : (
                  <Text
                    style={{
                      color: colors.textLight,
                      fontSize: 14,
                      fontWeight: '600',
                    }}
                  >
                    Annuler
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};