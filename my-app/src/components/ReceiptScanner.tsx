import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  Alert,
  Modal,
  ActivityIndicator,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../context/AuthContext';
import { extractReceiptText } from '../services/ReservationApi';
import { validateNumeroSupport, validateTotal } from '../utils/validation';
import { colors } from '../styles/theme';
import styles from './ReceiptScanner.styles';

const confirmOverlayStyles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  text: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
  },
});

interface OCRResult {
  text: string;
  confidence: number;
  numeroSupport?: string;
  total?: number;
}

interface ReceiptScannerProps {
  onReceiptScanned: (data: { numeroSupport: string; total?: number; imageUri?: string }) => void;
  isVisible: boolean;
  onClose: () => void;
  isConfirming?: boolean;
}

export const ReceiptScanner: React.FC<ReceiptScannerProps> = ({
  onReceiptScanned,
  isVisible,
  onClose,
  isConfirming = false,
}) => {
  const { accessToken } = useAuth();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [ocrResult, setOcrResult] = useState<OCRResult | null>(null);
  const [manualInput, setManualInput] = useState<string>('');
  const [manualTotal, setManualTotal] = useState<string>('');
  const [showManualInput, setShowManualInput] = useState(false);
  const [numeroSupportError, setNumeroSupportError] = useState<string | null>(null);
  const [totalError, setTotalError] = useState<string | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const totalInputRef = useRef<TextInput>(null);

  const requestPermissions = async () => {
    const result = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (result.status === 'granted') {
      return true;
    }

    if (result.status === 'denied') {
      Alert.alert(
        'Permission requise',
        'L\'accès à la galerie est nécessaire pour sélectionner des images.'
      );
    }

    return false;
  };

  const pickImage = async () => {
    const hasPermission = await requestPermissions();
    if (!hasPermission) return;

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setSelectedImage(result.assets[0].uri);
        setOcrResult(null);
        setShowManualInput(false);
        setOcrError(null);
      }
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de sélectionner l\'image');
    }
  };

  const takePhoto = async () => {
    const cameraPermission = await ImagePicker.requestCameraPermissionsAsync();

    if (cameraPermission.status !== 'granted') {
      Alert.alert(
        'Permission requise',
        'L\'accès à la caméra est nécessaire pour prendre des photos.'
      );
      return;
    }

    try {
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setSelectedImage(result.assets[0].uri);
        setOcrResult(null);
        setShowManualInput(false);
        setOcrError(null);
      }
    } catch (error) {
      Alert.alert('Erreur', 'Impossible de prendre la photo');
    }
  };

  const processReceipt = async () => {
    if (!selectedImage) return;

    setIsProcessing(true);
    setOcrError(null);
    try {
      const apiResult = await extractReceiptText(selectedImage, accessToken);
      const result: OCRResult = {
        text: apiResult.text,
        confidence: apiResult.confidence,
        numeroSupport: apiResult.numero_support,
        total: apiResult.total,
      };
      setOcrResult(result);

      if (result.numeroSupport) {
        const totalText = result.total ? `\nTotal détecté : ${result.total.toFixed(2)} MAD` : '';
        Alert.alert(
          'Données détectées !',
          `Numéro de support : ${result.numeroSupport}${totalText}\n\nConfiance : ${Math.round(result.confidence * 100)}%\n\nVérifiez les données ci-dessous, puis cliquez sur "Confirmer" pour valider.`,
          [
            {
              text: 'Modifier manuellement',
              onPress: () => {
                setManualInput(result.numeroSupport || '');
                setManualTotal(result.total?.toString() || '');
                setShowManualInput(true);
                setOcrResult(null);
              },
            },
            { text: 'OK', style: 'cancel' },
          ]
        );
      } else {
        setShowManualInput(true);
        Alert.alert(
          'Aucun numéro détecté',
          'Impossible de détecter automatiquement le numéro de support. Veuillez le saisir manuellement.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Une erreur est survenue lors du traitement de l\'image. Veuillez réessayer.';
      setOcrError(message);
      setOcrResult(null);
      setShowManualInput(true);
    } finally {
      setIsProcessing(false);
    }
  };

  const resetScanner = () => {
    Keyboard.dismiss();
    setSelectedImage(null);
    setOcrResult(null);
    setManualInput('');
    setManualTotal('');
    setShowManualInput(false);
    setIsProcessing(false);
    setNumeroSupportError(null);
    setTotalError(null);
    setOcrError(null);
  };

  const handleRetryOcr = () => {
    setOcrError(null);
    processReceipt();
  };

  const handleGoToManualFromError = () => {
    setOcrError(null);
    setShowManualInput(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleManualInputChange = (text: string) => {
    // Remove spaces for numero support format
    const cleaned = text.replace(/\s/g, '');
    setManualInput(cleaned);
    // Clear error when user starts typing
    if (numeroSupportError) {
      setNumeroSupportError(null);
    }
  };

  const handleManualTotalChange = (text: string) => {
    setManualTotal(text);
    if (totalError) {
      setTotalError(null);
    }
  };

  const handleManualInput = async () => {
    // Clear previous errors
    setNumeroSupportError(null);
    setTotalError(null);

    // Validate numero support
    const numeroValidation = await validateNumeroSupport(manualInput.trim());
    if (!numeroValidation.isValid) {
      setNumeroSupportError(numeroValidation.error || 'Numéro de support invalide');
      return;
    }

    // Validate total if provided
    if (manualTotal.trim()) {
      const totalValidation = await validateTotal(manualTotal.trim());
      if (!totalValidation.isValid) {
        setTotalError(totalValidation.error || 'Montant invalide');
        return;
      }

      // Submit with validated values
      setShowManualInput(false);
      onReceiptScanned({
        numeroSupport: manualInput.trim(),
        total: totalValidation.value,
        imageUri: selectedImage || undefined
      });
      resetScanner();
    } else {
      // Submit without total
      setShowManualInput(false);
      onReceiptScanned({
        numeroSupport: manualInput.trim(),
        total: undefined,
        imageUri: selectedImage || undefined
      });
      resetScanner();
    }
  };

  const handleConfirm = () => {
    if (ocrResult?.numeroSupport) {
      onReceiptScanned({
        numeroSupport: ocrResult.numeroSupport,
        total: ocrResult.total,
        imageUri: selectedImage || undefined
      });
      // Reset scanner state after submitting
      resetScanner();
    } else {
      Alert.alert('Erreur', 'Veuillez d\'abord scanner un reçu ou saisir le numéro manuellement');
    }
  };

  // Reset scanner state when modal closes
  useEffect(() => {
    if (!isVisible) {
      resetScanner();
    }
  }, [isVisible]);

  return (
    <Modal
      visible={isVisible}
      animationType="slide"
      presentationStyle="pageSheet"
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 60 : 24}
      >
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeButton}
            disabled={isConfirming}
          >
            <Ionicons name="close" size={24} color={isConfirming ? colors.textTertiary : colors.primary} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scanner le reçu</Text>
          <View style={{ width: 40 }} />
        </View>

        {isConfirming && (
          <View style={confirmOverlayStyles.overlay} pointerEvents="box-only">
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={confirmOverlayStyles.text}>Confirmation en cours...</Text>
          </View>
        )}

        <ScrollView
          ref={scrollRef}
          style={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={showManualInput ? { paddingBottom: 200 } : undefined}
        >
          <Text style={styles.instruction}>
            Scannez le reçu pour extraire le numéro de support exact
          </Text>

          {!selectedImage ? (
            <View style={styles.uploadSection}>
              <View style={styles.uploadIcon}>
                <Ionicons name="receipt-outline" size={64} color={colors.primary} />
              </View>
              <Text style={styles.uploadText}>
                Aucun reçu sélectionné
              </Text>

              <View style={styles.buttonRow}>
                <TouchableOpacity style={styles.primaryButton} onPress={takePhoto}>
                  <Ionicons name="camera-outline" size={20} color="#fff" />
                  <Text style={styles.primaryButtonText}>Prendre une photo</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.secondaryButton}
                  onPress={pickImage}
                >
                  <Ionicons name="images-outline" size={20} color={colors.primary} />
                  <Text style={styles.secondaryButtonText}>
                    Choisir une image
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.imageSection}>
              <Image source={{ uri: selectedImage as string }} style={styles.receiptImage} />
              
              <View style={styles.imageActions}>
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => { Keyboard.dismiss(); resetScanner(); }}
                >
                  <Ionicons name="refresh-outline" size={20} color={colors.danger} />
                  <Text style={styles.actionButtonText}>Changer l'image</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionButton, styles.processButton]}
                  onPress={() => { Keyboard.dismiss(); processReceipt(); }}
                  disabled={isProcessing}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Ionicons name="scan-outline" size={20} color="#fff" />
                  )}
                  <Text style={[styles.actionButtonText, styles.processButtonText]}>
                    {isProcessing ? 'Traitement OCR...' : 'Traiter le reçu'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* OCR error banner */}
              {ocrError ? (
                <View style={styles.ocrErrorBanner}>
                  <View style={styles.ocrErrorHeader}>
                    <Ionicons name="warning-outline" size={24} color={colors.dangerDark} />
                    <Text style={styles.ocrErrorTitle}>Reconnaissance échouée</Text>
                  </View>
                  <Text style={styles.ocrErrorMessage}>{ocrError}</Text>
                  <View style={styles.ocrErrorActions}>
                    <TouchableOpacity
                      style={[styles.actionButton, styles.ocrRetryButton]}
                      onPress={handleRetryOcr}
                      disabled={isProcessing}
                    >
                      <Ionicons name="refresh-outline" size={18} color="#fff" />
                      <Text style={styles.ocrRetryButtonText}>Réessayer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionButton, styles.ocrManualButton]}
                      onPress={handleGoToManualFromError}
                    >
                      <Ionicons name="create-outline" size={18} color={colors.primary} />
                      <Text style={styles.ocrManualButtonText}>Saisir manuellement</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {/* Résultat de l'OCR */}
              {ocrResult && (
                <View style={styles.ocrResultSection}>
                  <Text style={styles.ocrResultTitle}>
                    Résultat de la reconnaissance OCR
                  </Text>
                  
                  <View style={styles.confidenceIndicator}>
                    <Text style={styles.confidenceLabel}>
                      Confiance : {Math.round(ocrResult.confidence * 100)}%
                    </Text>
                    <View style={styles.confidenceBar}>
                      <View 
                        style={[
                          styles.confidenceFill, 
                          { width: `${ocrResult.confidence * 100}%` }
                        ]} 
                      />
                    </View>
                  </View>

                  {ocrResult.numeroSupport ? (
                    <View style={styles.numeroSupportResult}>
                      <Text style={styles.numeroSupportLabel}>
                        Numéro de support détecté :
                      </Text>
                      <Text style={styles.numeroSupportValue}>
                        {ocrResult.numeroSupport}
                      </Text>
                      {ocrResult.total != null && typeof ocrResult.total === 'number' && (
                        <>
                          <Text style={styles.numeroSupportLabel}>
                            Total détecté :
                          </Text>
                          <Text style={styles.numeroSupportValue}>
                            {ocrResult.total.toFixed(2)} MAD
                          </Text>
                        </>
                      )}
                      <TouchableOpacity style={styles.confirmButton} onPress={handleConfirm}>
                        <Ionicons name="checkmark-outline" size={20} color="#fff" />
                        <Text style={styles.confirmButtonText}>Confirmer</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.noNumeroSupport}>
                      <Text style={styles.noNumeroSupportText}>
                        Aucun numéro de support détecté dans le reçu
                      </Text>
                      <TouchableOpacity 
                        style={styles.manualInputButton} 
                        onPress={() => setShowManualInput(true)}
                      >
                        <Ionicons name="create-outline" size={20} color={colors.primary} />
                        <Text style={styles.manualInputButtonText}>Saisir manuellement</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* Affichage du texte extrait */}
                  <View style={styles.extractedTextSection}>
                    <Text style={styles.extractedTextTitle}>Texte extrait du reçu :</Text>
                    <ScrollView style={styles.extractedTextContainer}>
                      <Text style={styles.extractedText}>{ocrResult.text}</Text>
                    </ScrollView>
                  </View>
                </View>
              )}

              {/* Saisie manuelle du numéro et du total */}
              {showManualInput && (
                <View style={styles.manualInputSection}>
                  <Text style={styles.manualInputLabel}>
                    Saisissez le numéro de support du reçu :
                  </Text>
                  <TextInput
                    style={[
                      styles.manualInput,
                      numeroSupportError && { borderColor: colors.danger, borderWidth: 1 }
                    ]}
                    value={manualInput}
                    onChangeText={handleManualInputChange}
                    placeholder="Ex: 2-95600971"
                    placeholderTextColor="#999"
                    keyboardType="default"
                    autoFocus
                    maxLength={25}
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => totalInputRef.current?.focus()}
                    onFocus={() => {
                      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
                    }}
                  />
                  {numeroSupportError && (
                    <Text style={styles.manualErrorText}>
                      {numeroSupportError}
                    </Text>
                  )}
                  <Text style={[styles.manualInputLabel, { marginTop: 16 }]}>
                    Saisissez le total (optionnel) :
                  </Text>
                  <TextInput
                    ref={totalInputRef}
                    style={[
                      styles.manualInput,
                      totalError && { borderColor: colors.danger, borderWidth: 1 }
                    ]}
                    value={manualTotal}
                    onChangeText={handleManualTotalChange}
                    placeholder="Ex: 230.00"
                    placeholderTextColor="#999"
                    keyboardType="decimal-pad"
                    maxLength={15}
                    returnKeyType="done"
                    onSubmitEditing={() => Keyboard.dismiss()}
                    onFocus={() => {
                      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
                    }}
                  />
                  {totalError && (
                    <Text style={styles.manualErrorText}>
                      {totalError}
                    </Text>
                  )}
                  <TouchableOpacity style={styles.confirmButton} onPress={handleManualInput}>
                    <Ionicons name="checkmark-outline" size={20} color="#fff" />
                    <Text style={styles.confirmButtonText}>Confirmer</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </ScrollView>
      </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};
