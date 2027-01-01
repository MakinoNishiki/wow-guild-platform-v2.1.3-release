"""Only used by the release checker for the trading post's compressed index."""
from collections import deque
from contextlib import closing
import http.client
import socket
import ssl
import sys
import time


ORIGIN_RATE = '245760'
# Keep audit HEAD/GET distinct from cached ordinary HEAD. The gateway strips
# the fixed suffix before reading the same file. No dynamic cache busters.
PATH = '/trading-post/wardrobe/index.json?wb-pace=1'
HEADERS = {'Accept-Encoding': 'gzip', 'Connection': 'close',
           'User-Agent': 'WoWButler-Index-Verify/1', 'Cache-Control': 'no-cache'}
RATE = 96 * 1024
BLOCK = 8192
LIMIT = 16 * 1024 * 1024


def connect(host, port):
    # Set the receive buffer BEFORE TCP negotiation. Reading slowly from a
    # large auto-tuned socket (or a buffered HTTP client) can still let the
    # server send most of the file at once.
    for family, kind, proto, _, address in socket.getaddrinfo(
            host, port, type=socket.SOCK_STREAM):
        sock = socket.socket(family, kind, proto)
        try:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 32768)
            sock.settimeout(15)
            sock.connect(address)
            return sock
        except OSError:
            sock.close()
    raise OSError('index connection failed')


def require_lane(response):
    if response.getheader('X-WB-Index-Pace') != ORIGIN_RATE:
        raise ValueError('index origin pacing not confirmed')


def open_request(context, host, port, method):
    conn = http.client.HTTPSConnection(host, port, context=context)
    try:
        with connect(host, port) as sock:
            conn.sock = context.wrap_socket(sock, server_hostname=host)
        conn.request(method, PATH, headers=HEADERS)
        return conn
    except Exception:
        conn.close()
        raise


def read_index(context, host, port, output):
    context.set_alpn_protocols(['http/1.1'])
    # Fail closed before asking the public edge for a full, possibly buffered
    # object. This additional HEAD never substitutes for GET or either range.
    with closing(open_request(context, host, port, 'HEAD')) as probe:
        with probe.getresponse() as head:
            if head.status != 200:
                output.write(f'{head.status} -\n'.encode('ascii'))
                return
            require_lane(head)
    conn = open_request(context, host, port, 'GET')
    try:
        # A fully buffering edge can take ~40 seconds at 240 KiB/s.
        # The parent also enforces a 90s absolute wall clock deadline.
        conn.sock.settimeout(60)
        with conn.getresponse() as response:
            if response.status == 200:
                require_lane(response)
            coding = response.getheader('Content-Encoding', '').lower().strip()
            if coding not in ('gzip', 'deflate', 'br', 'zstd') or response.status != 200:
                # Report HTTP status to the existing retry policy. Never
                # follow redirects or consume an uncompressed/error body.
                output.write(f'{response.status} -\n'.encode('ascii'))
                return
            output.write(f'200 {coding}\n'.encode('ascii'))
            # Rolling application reads, not TCP packets or total host traffic.
            recent = deque()
            total = window = peak = 0
            start = time.monotonic()
            while chunk := response.read(BLOCK):
                total += len(chunk)
                if total > LIMIT:
                    raise ValueError('compressed index too large')
                now = time.monotonic()
                while recent and recent[0][0] <= now - 1:
                    window -= recent.popleft()[1]
                recent.append((now, len(chunk)))
                window += len(chunk)
                peak = max(peak, window)
                output.write(chunk)
                # Enforce the budget on encoded bytes, with no catch-up
                # credit after network stalls. TLS and TCP can buffer ahead.
                time.sleep(len(chunk) / RATE)
            if response.length:
                raise ValueError('truncated response')
            return total, round(1000 * (time.monotonic() - start)), peak
    finally:
        conn.close()


if __name__ == '__main__':
    try:
        stats = read_index(ssl.create_default_context(), 'wow.ddctl.com', 443, sys.stdout.buffer)
        if stats:
            print('WB_INDEX', *stats, file=sys.stderr)
    except ssl.SSLCertVerificationError:
        sys.exit(65)
    except OSError:
        sys.exit(75)
    except (ValueError, http.client.HTTPException):
        sys.exit(65)
