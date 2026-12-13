import React from 'react';
import { render, act, screen } from '@testing-library/react';
import CameraFeeds from './CamFeed';
import cameraConfig from '../../config/cameraConfig';

// Minimal WebSocket double that records every connection so tests can check
// how many sockets were opened, which URLs they used and whether they closed.
class FakeWebSocket {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.closed = false;
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
    this.onclose = null;
    FakeWebSocket.instances.push(this);
  }

  close() {
    this.closed = true;
  }
}

const expectedUrls = [
  cameraConfig.cameras.frontView.wsUrl,
  cameraConfig.cameras.armCamera.wsUrl,
  cameraConfig.cameras.armVideo.wsUrl,
  cameraConfig.zedCameras.zedDepth.wsUrl,
];

describe('CameraFeeds websocket lifecycle', () => {
  const OriginalWebSocket = global.WebSocket;

  beforeEach(() => {
    FakeWebSocket.instances = [];
    global.WebSocket = FakeWebSocket;
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    global.WebSocket = OriginalWebSocket;
    jest.restoreAllMocks();
  });

  test('opens one socket per camera URL on mount', () => {
    render(<CameraFeeds />);

    const urls = FakeWebSocket.instances.map((ws) => ws.url).sort();
    expect(urls).toEqual([...expectedUrls].sort());
  });

  test('does not reconnect when the component re-renders', () => {
    const { rerender } = render(<CameraFeeds />);
    const initialCount = FakeWebSocket.instances.length;

    // Re-render several times; effects must not tear down and reopen sockets.
    rerender(<CameraFeeds />);
    rerender(<CameraFeeds />);
    rerender(<CameraFeeds />);

    expect(FakeWebSocket.instances.length).toBe(initialCount);
    expect(FakeWebSocket.instances.some((ws) => ws.closed)).toBe(false);
  });

  test('closes every socket on unmount', () => {
    const { unmount } = render(<CameraFeeds />);

    unmount();

    expect(FakeWebSocket.instances.length).toBe(expectedUrls.length);
    FakeWebSocket.instances.forEach((ws) => expect(ws.closed).toBe(true));
  });

  test('shows frames that arrive on a regular camera socket', () => {
    render(<CameraFeeds />);

    const frontView = FakeWebSocket.instances.find(
      (ws) => ws.url === cameraConfig.cameras.frontView.wsUrl
    );
    act(() => {
      frontView.onmessage({ data: 'AAAA' });
    });

    const img = screen.getByAltText('Front View');
    expect(img.getAttribute('src')).toBe('data:image/jpeg;base64,AAAA');
  });
});
