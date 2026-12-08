import { Redirect } from 'expo-router';
import { useRise } from '@/state/store';

export default function Index() {
  const onboarded = useRise((s) => s.onboarded);
  return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}
