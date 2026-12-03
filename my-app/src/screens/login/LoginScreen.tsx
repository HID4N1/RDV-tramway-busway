import React, { useState, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, ScrollView, StatusBar, Keyboard, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { validateLogin } from '../../utils/validation';
import { Toast } from '../../components/Toast';
import type { RootStackParamList } from '../../navigation/AppNavigator';
import styles from './LoginScreen.styles';

type LoginNavigationProp = NativeStackNavigationProp<RootStackParamList, 'Login'>;

export const LoginScreen: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error'>('error');
  const { login } = useAuth();
  const navigation = useNavigation<LoginNavigationProp>();
  const submitInProgress = useRef(false);

  const passwordInputRef = useRef<TextInput>(null);

  const showErrorToast = (message: string) => {
    setToastMessage(message);
    setToastType('error');
    setToastVisible(true);
  };

  const handleUsernameChange = (text: string) => {
    setUsername(text);
    if (usernameError) setUsernameError(null);
    if (toastVisible) setToastVisible(false);
  };

  const handlePasswordChange = (text: string) => {

    setPassword(text);
    if (passwordError) setPasswordError(null);
    if (toastVisible) setToastVisible(false);
  };

  const handleLogin = async () => {
    if (submitInProgress.current) return;
    setUsernameError(null);
    setPasswordError(null);
    setToastVisible(false);

    const validation = await validateLogin({ username, password });
    if (!validation.isValid) {
      if (validation.errors) {
        const uErr = validation.errors.username ?? null;
        const pErr = validation.errors.password ?? null;
        if (uErr) setUsernameError(uErr);
        if (pErr) setPasswordError(pErr);
        if (uErr && pErr) {
          showErrorToast('Vérifiez le nom d\'utilisateur et le mot de passe.');
        } else if (uErr) {
          showErrorToast(uErr);
        } else if (pErr) {
          showErrorToast(pErr);
        }
      }
      return;
    }

    submitInProgress.current = true;
    setIsLoading(true);
    Keyboard.dismiss();
    try {
      await login(username, password);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Une erreur est survenue.';
      showErrorToast(msg);
    } finally {
      submitInProgress.current = false;
      setIsLoading(false);
    }
  };


  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#FF6B35" />
      
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoContainer}>
            <View style={styles.logoBackground}>
              <Ionicons name="person-circle-outline" size={100} color="#FF6B35" />
            </View>
            <Text style={styles.title}>Agent Space</Text>
          </View>

          <View style={styles.formContainer}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>Connexion</Text>
              <Text style={styles.formSubtitle}>Entrez vos identifiants pour continuer</Text>
            </View>

            {/* Champ Username */}
            <View style={[styles.inputContainer, usernameError && styles.inputContainerError]}>
              <View style={styles.inputIcon}>
                <Ionicons name="person-outline" size={20} color="#FF6B35" />
              </View>
              <TextInput
                style={styles.input}
                placeholder="Nom d'utilisateur"
                placeholderTextColor="#95A5A6"
                value={username}
                onChangeText={handleUsernameChange}
                keyboardType="default"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="username"
                maxLength={50}
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => passwordInputRef.current?.focus()}
                editable={!isLoading}
              />
            </View>

            {/* Champ Mot de passe */}
            <View style={[styles.inputContainer, passwordError && styles.inputContainerError]}>
              <View style={styles.inputIcon}>
                <Ionicons name="lock-closed-outline" size={20} color="#FF6B35" />
              </View>
              <TextInput
                ref={passwordInputRef}
                style={styles.input}
                placeholder="Mot de passe"
                placeholderTextColor="#95A5A6"
                value={password}
                onChangeText={handlePasswordChange}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="password"
                maxLength={128}
                returnKeyType="done"
                onSubmitEditing={() => { Keyboard.dismiss(); handleLogin(); }}
                editable={!isLoading}
              />
              <TouchableOpacity
                onPress={() => setShowPassword(!showPassword)}
                style={styles.eyeIcon}
                disabled={isLoading}
              >
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color="#FF6B35"
                />
              </TouchableOpacity>
            </View>

            {/* Bouton de connexion */}
            <TouchableOpacity
              style={[styles.loginButton, isLoading && styles.loginButtonDisabled]}
              onPress={handleLogin}
              disabled={isLoading}
              activeOpacity={0.9}
            >
              {isLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color="white" />
                  <Text style={styles.loginButtonText}>Connexion en cours...</Text>
                </View>
              ) : (
                <>
                  <Ionicons name="log-in-outline" size={20} color="white" />
                  <Text style={styles.loginButtonText}>Se connecter</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              © 2025 Agent de Livraison - Tous droits réservés
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <Toast
        visible={toastVisible}
        message={toastMessage}
        type={toastType}
        duration={3000}
        onDismiss={() => setToastVisible(false)}
      />
    </SafeAreaView>
  );
};
 
