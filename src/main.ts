import './styles.css';
import { ExhibitionApp } from './app/ExhibitionApp';
import { StartupScreen } from './app/StartupScreen';

const viewport = document.querySelector<HTMLDivElement>('#viewport')!;
const status = document.querySelector<HTMLParagraphElement>('#status')!;

let app: ExhibitionApp | undefined;
const startup = new StartupScreen(viewport);
try {
  app = new ExhibitionApp(viewport, status, startup.update);
  app.start();
} catch (error) {
  console.error('The 3D scene could not start.', error);
  status.textContent = 'The 3D scene could not start. Check that WebGL 2 is enabled in your browser.';
  status.classList.add('status-error');
  startup.fail();
}

if (import.meta.hot) import.meta.hot.dispose(() => { app?.dispose(); startup.dispose(); });
