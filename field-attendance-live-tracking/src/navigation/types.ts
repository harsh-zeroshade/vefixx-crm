import type { NavigatorScreenParams } from '@react-navigation/native';
import type { PunchMode } from '../types';

export type MainTabParamList = {
  Home: undefined;
  Tasks: undefined;
  History: undefined;
  Leave: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  Selfie: { mode: PunchMode };
  FaceSetup: undefined;
  ChangePassword: undefined;
};