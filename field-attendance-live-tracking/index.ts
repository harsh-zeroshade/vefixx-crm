import { registerRootComponent } from 'expo';

// Define the background location task before the app renders so a headless
// wake-up (app killed) can always find the registered task.
import './src/lib/tracking';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
