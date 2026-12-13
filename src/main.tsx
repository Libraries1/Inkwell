import { render } from 'preact';
import { App } from './ui/App';
import './styles.css';
import './raven.css';

render(<App />, document.getElementById('app')!);
