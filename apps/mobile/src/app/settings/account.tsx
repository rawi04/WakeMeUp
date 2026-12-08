import { useEffect, useState } from 'react';
import { Alert, Share, StyleSheet, TextInput, View } from 'react-native';
import { Banner, Button, Card, Divider, ListRow, Screen, Section, Segmented, Skeleton, Text } from '@/components/ui';
import { ApiError, apiConfigured, deleteAccount, exportAccount, login, me, register, signOut, type Account } from '@/services/api';
import { useRise } from '@/state/store';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type as typeScale } from '@/theme/tokens';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 10;

export default function AccountScreen() {
  const [account, setAccount] = useState<Account | null | undefined>(apiConfigured ? undefined : null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!apiConfigured) return;
    me()
      .then(setAccount)
      .catch((e: unknown) => {
        setAccount(null);
        setError(e instanceof Error ? e.message : 'Couldn’t reach the server.');
      });
  }, []);

  if (!apiConfigured) {
    return (
      <Screen edges={['bottom']}>
        <Card>
          <View style={{ gap: space[2] }}>
            <Text variant="headline">No account needed</Text>
            <Text variant="callout" color="textSecondary">
              This version of Rise isn’t connected to a server, so everything stays on this phone. Accounts add backup across devices and live route estimates.
            </Text>
            <Text variant="footnote" color="textSecondary">Developers: set EXPO_PUBLIC_API_URL to the Rise backend to enable accounts.</Text>
          </View>
        </Card>
      </Screen>
    );
  }

  if (account === undefined) {
    return (
      <Screen edges={['bottom']}>
        <Skeleton height={120} rounded={16} />
      </Screen>
    );
  }

  if (account) {
    return (
      <Screen edges={['bottom']}>
        <Card padded={false}>
          <ListRow title={account.email} subtitle={`Time zone ${account.timezone}`} />
        </Card>
        <View style={{ gap: space[2] }}>
          <Button
            label="Export account data"
            variant="secondary"
            onPress={() =>
              void exportAccount()
                .then((d) => Share.share({ message: JSON.stringify(d, null, 2) }))
                .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Export failed.'))
            }
          />
          <Button label="Sign out" variant="secondary" onPress={() => void signOut().then(() => setAccount(null))} />
          <Button
            label="Delete account"
            variant="danger"
            onPress={() =>
              Alert.alert('Delete your Rise account?', 'Your account and everything stored on the server are permanently deleted. Data on this phone stays until you remove it in Privacy & data.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete account', style: 'destructive', onPress: () => void deleteAccount().then(() => setAccount(null)).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Deletion failed.')) },
              ])
            }
          />
        </View>
        {error ? <Banner tone="danger" title="Something went wrong" message={error} /> : null}
      </Screen>
    );
  }

  return <SignIn onSignedIn={setAccount} initialError={error} />;
}

function SignIn({ onSignedIn, initialError }: { onSignedIn: (a: Account) => void; initialError: string | null }) {
  const { colors } = useTheme();
  const tz = useRise((s) => s.preferences.timeZone);
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  const emailError = email && !EMAIL_RE.test(email.trim()) ? 'Enter a valid email address.' : null;
  const passwordError = mode === 'register' && password && password.length < MIN_PASSWORD ? `Use at least ${MIN_PASSWORD} characters.` : null;
  const canSubmit = EMAIL_RE.test(email.trim()) && password.length >= (mode === 'register' ? MIN_PASSWORD : 1);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onSignedIn(mode === 'register' ? await register(email.trim(), password, tz) : await login(email.trim(), password));
    } catch (e) {
      setError(e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const input = [styles.input, typeScale.body, { color: colors.text, borderColor: colors.borderStrong, backgroundColor: colors.surface }];
  return (
    <Screen edges={['bottom']}>
      <Segmented label="Account" options={[{ value: 'register', label: 'Create account' }, { value: 'login', label: 'Sign in' }]} value={mode} onChange={setMode} />
      <Section>
        <Card>
          <View style={{ gap: space[2] }}>
            <Text variant="caption" color="textSecondary">EMAIL</Text>
            <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" accessibilityLabel="Email" style={input} />
            {emailError ? <Text variant="footnote" color="danger">{emailError}</Text> : null}
            <Divider />
            <Text variant="caption" color="textSecondary">PASSWORD</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              textContentType={mode === 'register' ? 'newPassword' : 'password'}
              accessibilityLabel="Password"
              style={input}
            />
            {passwordError ? <Text variant="footnote" color="danger">{passwordError}</Text> : null}
          </View>
        </Card>
      </Section>
      <Button label={mode === 'register' ? 'Create account' : 'Sign in'} onPress={() => void submit()} loading={busy} disabled={!canSubmit} />
      {error ? <Banner tone="danger" title="Couldn’t sign in" message={error} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2], minHeight: 48 },
});
