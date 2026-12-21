import { MobileImmersion } from './ui/MobileImmersion';
import './styles.css';
import './storytelling/storytelling.css';
import './ui/glass.css';
import { NavigationGuide } from './navigation/NavigationGuide';
import { ExhibitionApp } from './app/ExhibitionApp';
import { StartupScreen } from './app/StartupScreen';

const viewport = document.querySelector<HTMLDivElement>('#viewport')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;

let app: ExhibitionApp | undefined;
const startup = new StartupScreen(viewport);
let navigationGuide: NavigationGuide | undefined;
let mobileImmersion: MobileImmersion | undefined;
try {
  app = new ExhibitionApp(viewport, status, startup.update);
  navigationGuide = new NavigationGuide(viewport.querySelector('canvas'));
  mobileImmersion = new MobileImmersion();
  app.start();
} catch (error) {
  console.error('The 3D scene could not start.', error);
  status.textContent = 'The 3D scene could not start. Check that WebGL 2 is enabled in your browser.';
  status.classList.add('status-error');
  startup.fail();
}

if (import.meta.hot) import.meta.hot.dispose(() => { mobileImmersion?.dispose(); navigationGuide?.dispose(); app?.dispose(); startup.dispose(); });
