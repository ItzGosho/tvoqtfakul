import { Component, type ReactNode } from 'react';
import { StatusPage } from '../components/ui';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="main-container">
        <StatusPage title="Не успяхме да покажем страницата" description="Презареди, за да опиташ отново.">
          <button className="primary" onClick={() => window.location.reload()}>
            Презареди
          </button>
        </StatusPage>
      </main>
    ) : (
      this.props.children
    );
  }
}
