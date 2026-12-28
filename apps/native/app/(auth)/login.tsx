import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  Image,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '../../hooks/useAuth';
import { SocialLoginButton } from '../../components/auth/SocialLoginButton';
import { supabase } from '../../utils/supabase';
import type { OAuthProvider } from '@repo/types';
import { useHideSplashOnMount } from '@/hooks/useHideSplashOnMount';

const { height } = Dimensions.get('window');

// Google Play 심사자는 구글 로그인을 쓸 수 없어 이메일 로그인 화면이 따로 필요하다.
const openReviewerLogin =
  Platform.OS === 'android'
    ? () => router.push('/(auth)/email-login')
    : undefined;

export default function LoginScreen() {
  const { signInWithOAuth, user, needsProfile, loading } = useAuth();
  const [loadingProvider, setLoadingProvider] = useState<OAuthProvider | null>(
    null
  );

  useHideSplashOnMount();

  // 인증 완료 시 리다이렉트 (패스워드 로그인 대응)
  useEffect(() => {
    if (!loading && user) {
      router.replace(needsProfile ? '/(auth)/profile-setup' : '/(tabs)');
    }
  }, [loading, user, needsProfile]);

  const devLogin = async (email: string) => {
    try {
      setLoadingProvider('google');
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: 'password123',
      });
      if (error) Alert.alert('로그인 실패', error.message);
    } finally {
      setLoadingProvider(null);
    }
  };

  const handleSocialLogin = async (provider: OAuthProvider) => {
    try {
      setLoadingProvider(provider);
      await signInWithOAuth(provider);
      // 로그인 성공 시 AuthContext와 authService에서 자동으로 라우팅 처리
    } catch (error) {
      console.error('Login error:', error);
    } finally {
      setLoadingProvider(null);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardView}
      >
        <View style={styles.content}>
          <View style={styles.headerSection}>
            <Pressable
              style={styles.logoContainer}
              onLongPress={openReviewerLogin}
              accessible={false}
              focusable={false}
            >
              <Image
                source={require('../../assets/images/icon.png')}
                style={styles.logo}
                resizeMode="contain"
              />
            </Pressable>
            <Text style={styles.greeting}>부기</Text>
            <Text style={styles.subtitle}>함께 만드는 우리의 가계부</Text>
          </View>

          <View style={styles.buttonSection}>
            <SocialLoginButton
              provider="google"
              onPress={() => handleSocialLogin('google')}
              loading={loadingProvider === 'google'}
              disabled={loadingProvider !== null}
            />
            {Platform.OS === 'ios' && (
              <>
                <View style={styles.buttonSpacing} />
                <SocialLoginButton
                  provider="apple"
                  onPress={() => handleSocialLogin('apple')}
                  loading={loadingProvider === 'apple'}
                  disabled={loadingProvider !== null}
                />
              </>
            )}

            {__DEV__ && (
              <View style={styles.devSection}>
                <Text style={styles.devLabel}>개발용 테스트 로그인</Text>
                <View style={styles.devButtons}>
                  <Pressable
                    style={styles.devButton}
                    onPress={() => devLogin('husband@test.com')}
                    disabled={loadingProvider !== null}
                  >
                    <Text style={styles.devButtonText}>김철수</Text>
                  </Pressable>
                  <Pressable
                    style={styles.devButton}
                    onPress={() => devLogin('wife@test.com')}
                    disabled={loadingProvider !== null}
                  >
                    <Text style={styles.devButtonText}>이영희</Text>
                  </Pressable>
                  <Pressable
                    style={styles.devButton}
                    onPress={() => devLogin('new@test.com')}
                    disabled={loadingProvider !== null}
                  >
                    <Text style={styles.devButtonText}>신규</Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardView: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
  },
  headerSection: {
    flex: 0.4,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: height * 0.08,
  },
  logoContainer: {
    marginBottom: 24,
  },
  logo: {
    width: 96,
    height: 96,
  },
  greeting: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#191919',
    marginBottom: 8,
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 16,
    color: '#8B8B8B',
    letterSpacing: -0.3,
  },
  buttonSection: {
    flex: 0.4,
    justifyContent: 'center',
    paddingVertical: 48,
  },
  buttonSpacing: {
    height: 12,
  },
  devSection: {
    marginTop: 32,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: '#E5E8EB',
    alignItems: 'center',
  },
  devLabel: {
    fontSize: 13,
    color: '#8B95A1',
    marginBottom: 12,
  },
  devButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  devButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E8EB',
    alignItems: 'center',
  },
  devButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#191F28',
  },
});
