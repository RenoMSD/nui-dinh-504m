// PeerJS WebRTC Online Co-op networking (2 devices via 4-digit Room Code)

const ROOM_PREFIX = 'bepnhaminh300-';

function randomRoomCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export class OnlineCoopManager {
  constructor(callbacks = {}) {
    this.callbacks = callbacks; // { onStatus, onConnected, onDisconnected, onMessage }
    this.peer = null;
    this.conn = null;
    this.role = 'local'; // 'local' | 'host' | 'guest'
    this.roomCode = '';
    this.connected = false;
  }

  _checkPeerLib() {
    if (typeof window.Peer === 'undefined') {
      throw new Error('Không tải được thư viện PeerJS (cần kết nối Internet để chơi Online 2 máy).');
    }
  }

  hostRoom(customCode) {
    this.disconnect();
    this._checkPeerLib();

    return new Promise((resolve, reject) => {
      const code = (customCode || randomRoomCode()).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      this.role = 'host';
      this.roomCode = code;
      this.callbacks.onStatus?.('Đang tạo phòng Online...');

      const peer = new window.Peer(`${ROOM_PREFIX}${code}`, {
        debug: 0,
      });
      this.peer = peer;

      const timeout = setTimeout(() => {
        if (!peer.open) {
          this.disconnect();
          reject(new Error('Kết nối máy chủ tạo phòng quá lâu, hãy thử lại!'));
        }
      }, 10000);

      peer.on('open', () => {
        clearTimeout(timeout);
        this.callbacks.onStatus?.(`Phòng ${code} đã sẵn sàng — gửi mã này cho người ấy!`);
        resolve(code);
      });

      peer.on('connection', (conn) => {
        // Only allow 1 partner at a time
        if (this.conn && this.conn.open) {
          conn.close();
          return;
        }
        this._attachConnection(conn);
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        if (err.type === 'unavailable-id' && !customCode) {
          // Retry with a fresh random code automatically
          this.hostRoom().then(resolve).catch(reject);
          return;
        }
        this.callbacks.onStatus?.(`Lỗi mạng: ${err.message || err.type}`);
        reject(err);
      });
    });
  }

  joinRoom(rawCode) {
    this.disconnect();
    this._checkPeerLib();

    const code = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) {
      return Promise.reject(new Error('Vui lòng nhập mã phòng 4 số!'));
    }

    return new Promise((resolve, reject) => {
      this.role = 'guest';
      this.roomCode = code;
      this.callbacks.onStatus?.(`Đang kết nối vào phòng ${code}...`);

      const peer = new window.Peer(undefined, { debug: 0 });
      this.peer = peer;

      const timeout = setTimeout(() => {
        if (!this.connected) {
          this.disconnect();
          reject(new Error(`Không tìm thấy phòng ${code}. Hãy kiểm tra lại mã phòng!`));
        }
      }, 11000);

      peer.on('open', () => {
        const conn = peer.connect(`${ROOM_PREFIX}${code}`, {
          reliable: true,
        });
        this._attachConnection(conn, () => {
          clearTimeout(timeout);
          resolve(code);
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        this.callbacks.onStatus?.(`Không thể vào phòng: ${err.type || err.message}`);
        reject(err);
      });
    });
  }

  _attachConnection(conn, onOpenOnce) {
    this.conn = conn;

    conn.on('open', () => {
      this.connected = true;
      this.callbacks.onStatus?.(`Đã kết nối thành công với người ấy! (Phòng ${this.roomCode})`);
      this.callbacks.onConnected?.(this.role, this.roomCode);
      onOpenOnce?.();
    });

    conn.on('data', (payload) => {
      if (payload && typeof payload === 'object') {
        this.callbacks.onMessage?.(payload);
      }
    });

    conn.on('close', () => {
      this.connected = false;
      this.callbacks.onStatus?.('Người ấy đã ngắt kết nối khỏi phòng.');
      this.callbacks.onDisconnected?.();
    });

    conn.on('error', () => {
      this.connected = false;
      this.callbacks.onDisconnected?.();
    });
  }

  send(msg) {
    if (this.conn && this.connected && this.conn.open) {
      try {
        this.conn.send(msg);
      } catch {
        // Ignore transient WebRTC buffer errors
      }
    }
  }

  disconnect() {
    this.connected = false;
    if (this.conn) {
      try { this.conn.close(); } catch {}
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch {}
      this.peer = null;
    }
    this.role = 'local';
    this.roomCode = '';
  }
}
