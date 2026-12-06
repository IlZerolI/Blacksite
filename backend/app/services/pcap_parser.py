"""Passive PCAP/PCAPNG parsing.

Only metadata is extracted; packet payloads are not stored or executed.
"""

from __future__ import annotations

import struct
from datetime import UTC, datetime
from typing import Any

MAX_PACKETS = 200000


def _ip_str(b: bytes) -> str:
    return ".".join(str(x) for x in b)


def _parse_dns_query(payload: bytes) -> str:
    # Minimal DNS query name extraction.
    if len(payload) < 12:
        return ""
    # skip header 12 bytes
    idx = 12
    labels = []
    try:
        while idx < len(payload):
            ln = payload[idx]
            if ln == 0:
                break
            if ln & 0xC0:
                break
            idx += 1
            labels.append(payload[idx:idx + ln].decode("ascii", errors="replace"))
            idx += ln
    except Exception:
        return ""
    return ".".join(labels)


def _parse_http(payload: bytes) -> tuple[str, str, str]:
    text = payload.split(b"\r\n", 1)[0].decode("latin-1", errors="replace")
    method = ""
    path = ""
    host = ""
    # request
    parts = text.split(" ", 2)
    if len(parts) >= 2 and parts[0].isalpha() and parts[0].isupper():
        method = parts[0]
        path = parts[1]
    # find Host header
    for line in payload.split(b"\r\n"):
        if line.lower().startswith(b"host:"):
            host = line.split(b":", 1)[1].strip().decode("latin-1", errors="replace")
    return method, host, path


def _parse_tls_sni(payload: bytes) -> str:
    # TLS ClientHello SNI extraction (best effort).
    if len(payload) < 5 or payload[0] != 0x16:
        return ""
    # skip record header 5
    pos = 5
    if pos + 4 > len(payload):
        return ""
    # handshake type 1
    if payload[pos] != 0x01:
        return ""
    pos += 4  # type + length (3)
    # skip client version 2 + random 32
    pos += 2 + 32
    if pos >= len(payload):
        return ""
    # session id
    sid_len = payload[pos]
    pos += 1 + sid_len
    # cipher suites
    if pos + 2 > len(payload):
        return ""
    cs_len = int.from_bytes(payload[pos:pos + 2], "big")
    pos += 2 + cs_len
    # compression methods
    if pos >= len(payload):
        return ""
    cm_len = payload[pos]
    pos += 1 + cm_len
    # extensions
    if pos + 2 > len(payload):
        return ""
    ext_len = int.from_bytes(payload[pos:pos + 2], "big")
    pos += 2
    end = pos + ext_len
    while pos + 4 <= end and pos + 4 <= len(payload):
        ext_type = int.from_bytes(payload[pos:pos + 2], "big")
        ext_size = int.from_bytes(payload[pos + 2:pos + 4], "big")
        pos += 4
        if ext_type == 0x0000 and pos + 2 <= len(payload):  # SNI
                sni_list_len = int.from_bytes(payload[pos:pos + 2], "big")
                p = pos + 2
                while p + 3 <= pos + 2 + sni_list_len:
                    name_type = payload[p]
                    name_len = int.from_bytes(payload[p + 1:p + 3], "big")
                    p += 3
                    if name_type == 0:
                        try:
                            return payload[p:p + name_len].decode("ascii")
                        except Exception:
                            return ""
                    p += name_len
        pos += ext_size
    return ""


def _parse_packet(ts: float, pkt: bytes, linktype: int) -> dict[str, Any] | None:
    if linktype == 1:  # Ethernet
        if len(pkt) < 14:
            return None
        ethertype = int.from_bytes(pkt[12:14], "big")
        off = 14
        if ethertype == 0x8100:  # VLAN
            ethertype = int.from_bytes(pkt[16:18], "big")
            off = 18
        if ethertype == 0x0800:
            ip = pkt[off:]
        elif ethertype == 0x86DD:
            # IPv6 basic
            if len(pkt) < off + 40:
                return None
            src = ":".join(f"{pkt[off+8+i]:x}{pkt[off+8+i+1]:x}" for i in range(0, 16, 2))  # rough
            dst = ":".join(f"{pkt[off+24+i]:x}{pkt[off+24+i+1]:x}" for i in range(0, 16, 2))
            proto = pkt[off + 6]
            length = len(pkt) - off
            info = f"IPv6 {src} -> {dst}"
            return {
                "timestamp": datetime.fromtimestamp(ts, tz=UTC),
                "src_ip": src,
                "dst_ip": dst,
                "src_port": None,
                "dst_port": None,
                "protocol": {6: "tcp", 17: "udp", 58: "icmpv6"}.get(proto, str(proto)),
                "length": length,
                "info": info,
                "dns_query": "",
                "http_method": "",
                "http_host": "",
                "http_path": "",
                "tls_sni": "",
                "extra": {},
            }
        else:
            return None
    elif linktype == 101:  # raw IP
        ip = pkt
        off = 0
    else:
        return None

    # IPv4
    if len(ip) < 20:
        return None
    ver_ihl = ip[0]
    if ver_ihl >> 4 != 4:
        return None
    ihl = (ver_ihl & 0x0F) * 4
    total_len = int.from_bytes(ip[2:4], "big")
    proto = ip[9]
    src = _ip_str(ip[12:16])
    dst = _ip_str(ip[16:20])
    payload = ip[ihl:total_len] if total_len <= len(ip) else ip[ihl:]
    sport = None
    dport = None
    protocol = {1: "icmp", 6: "tcp", 17: "udp"}.get(proto, str(proto))
    info = f"{src} -> {dst}"
    dns_query = ""
    http_method = ""
    http_host = ""
    http_path = ""
    tls_sni = ""

    if proto == 6 and len(payload) >= 20:  # TCP
        sport = int.from_bytes(payload[0:2], "big")
        dport = int.from_bytes(payload[2:4], "big")
        data_off = (payload[12] >> 4) * 4
        tcp_payload = payload[data_off:]
        if dport == 53 or sport == 53:
            protocol = "dns"
            dns_query = _parse_dns_query(tcp_payload)
        if dport == 80 or sport == 80 or tcp_payload.startswith((b"GET ", b"POST ", b"PUT ", b"DELETE ", b"HEAD ", b"HTTP/")):
            protocol = "http" if protocol != "dns" else protocol
            m, h, p = _parse_http(tcp_payload)
            if m:
                http_method = m
            if h:
                http_host = h
            if p:
                http_path = p
        if dport == 443 or sport == 443:
            sni = _parse_tls_sni(tcp_payload)
            if sni:
                tls_sni = sni
                protocol = "tls" if protocol not in ("http",) else protocol
        info = f"TCP {sport} -> {dport}"
    elif proto == 17 and len(payload) >= 8:  # UDP
        sport = int.from_bytes(payload[0:2], "big")
        dport = int.from_bytes(payload[2:4], "big")
        udp_payload = payload[8:]
        if dport == 53 or sport == 53:
            protocol = "dns"
            dns_query = _parse_dns_query(udp_payload)
        info = f"UDP {sport} -> {dport}"
    elif proto == 1:
        info = "ICMP"

    return {
        "timestamp": datetime.fromtimestamp(ts, tz=UTC),
        "src_ip": src,
        "dst_ip": dst,
        "src_port": sport,
        "dst_port": dport,
        "protocol": protocol,
        "length": total_len or len(pkt),
        "info": info,
        "dns_query": dns_query,
        "http_method": http_method,
        "http_host": http_host,
        "http_path": http_path,
        "tls_sni": tls_sni,
        "extra": {},
    }


def parse_pcap(data: bytes) -> tuple[int, list[dict[str, Any]], list[str], float | None, float | None]:
    warnings: list[str] = []
    records: list[dict[str, Any]] = []
    if len(data) < 24:
        return 1, [], ["File too small to be a PCAP."], None, None

    magic = data[0:4]
    if magic == b"\xd4\xc3\xb2\xa1":
        endian = "<"
    elif magic == b"\xa1\xb2\xc3\xd4":
        endian = ">"
    elif magic == b"\x4d\x3c\xb2\xa1":
        endian = "<"  # nanosecond
    elif magic == b"\xa1\xb2\x3c\x4d":
        endian = ">"
    else:
        # Maybe pcapng
        return parse_pcapng(data)

    try:
        _, vmaj, vmin, tz, sigfigs, snaplen, network = struct.unpack(endian + "IHHiIII", data[0:24])
    except struct.error:
        return 1, [], ["Invalid PCAP global header."], None, None

    off = 24
    ts_first = None
    ts_last = None
    count = 0
    while off + 16 <= len(data) and count < MAX_PACKETS:
        ts_sec, ts_frac, incl, orig = struct.unpack(endian + "IIII", data[off:off + 16])
        off += 16
        if off + incl > len(data):
            warnings.append("Truncated packet record.")
            break
        pkt = data[off:off + incl]
        off += incl
        # microsecond or nanosecond
        if magic in (b"\x4d\x3c\xb2\xa1", b"\xa1\xb2\x3c\x4d"):
            ts = ts_sec + ts_frac / 1e9
        else:
            ts = ts_sec + ts_frac / 1e6
        rec = _parse_packet(ts, pkt, network)
        if rec is not None:
            records.append(rec)
            if ts_first is None:
                ts_first = ts
            ts_last = ts
        count += 1
    if count >= MAX_PACKETS:
        warnings.append(f"Packet cap reached ({MAX_PACKETS}); remaining packets ignored.")
    return network, records, warnings, ts_first, ts_last


def parse_pcapng(data: bytes) -> tuple[int, list[dict[str, Any]], list[str], float | None, float | None]:
    warnings: list[str] = []
    records: list[dict[str, Any]] = []
    linktype = 1
    # interface timestamp resolution (power of 10)
    tsresol = 1e-6
    interfaces: list[int] = []
    off = 0
    ts_first = None
    ts_last = None
    count = 0

    # Determine endianness from SHB
    endian = "<"
    if len(data) < 12:
        return 1, [], ["File too small."], None, None

    while off + 8 <= len(data) and count < MAX_PACKETS:
        block_type = int.from_bytes(data[off:off + 4], "little")
        block_len = int.from_bytes(data[off + 4:off + 8], "little")
        if block_len < 12 or off + block_len > len(data):
            break
        block = data[off:off + block_len]
        # SHB
        if block_type == 0x0A0D0D0A:
            bom = int.from_bytes(block[8:12], "little")
            endian = "<" if bom == 0x1A2B3C4D else ">"
        elif block_type == 1:  # IDB
            lt = int.from_bytes(block[8:10], endian)
            linktype = lt
            interfaces.append(lt)
            # options parse tsresol
            opts_off = 12
            while opts_off + 4 <= block_len - 4:
                code = int.from_bytes(block[opts_off:opts_off + 2], endian)
                length = int.from_bytes(block[opts_off + 2:opts_off + 4], endian)
                if code == 0:
                    break
                if code == 9 and length >= 1:  # if_tsresol
                    val = block[opts_off + 4]
                    if val & 0x80:
                        tsresol = 2 ** (-(val & 0x7F))  # not exact but okay
                    else:
                        tsresol = 10 ** (-(val & 0x7F)) if val <= 9 else 1e-6
                opts_off += 4 + ((length + 3) // 4) * 4
        elif block_type == 6:  # EPB
            iface_id = int.from_bytes(block[8:12], endian)
            ts_high = int.from_bytes(block[12:16], endian)
            ts_low = int.from_bytes(block[16:20], endian)
            cap_len = int.from_bytes(block[20:24], endian)
            pkt = block[28:28 + cap_len]
            ts64 = (ts_high << 32) | ts_low
            ts = ts64 * tsresol
            lt = interfaces[iface_id] if iface_id < len(interfaces) else linktype
            rec = _parse_packet(ts, pkt, lt)
            if rec is not None:
                records.append(rec)
                if ts_first is None:
                    ts_first = ts
                ts_last = ts
            count += 1
        elif block_type == 3:  # SPB
            cap_len = int.from_bytes(block[8:12], endian)
            pkt = block[12:12 + cap_len]
            ts = None
            rec = _parse_packet(0, pkt, linktype) if False else None
            # SPB has no timestamp; skip timestamp
            if rec is not None:
                records.append(rec)
            count += 1
        off += block_len

    if not records:
        warnings.append("No packets could be parsed from the PCAPNG file.")
    return linktype, records, warnings, ts_first, ts_last


def parse_capture(data: bytes, filename: str) -> tuple[int, list[dict[str, Any]], list[str], float | None, float | None]:
    # Try pcap first.
    if len(data) >= 4 and data[0:4] in (b"\xd4\xc3\xb2\xa1", b"\xa1\xb2\xc3\xd4", b"\x4d\x3c\xb2\xa1", b"\xa1\xb2\x3c\x4d"):
        return parse_pcap(data)
    # pcapng
    if len(data) >= 4 and int.from_bytes(data[0:4], "little") == 0x0A0D0D0A:
        return parse_pcapng(data)
    # fallback try pcap
    lt, recs, warns, first, last = parse_pcap(data)
    if recs:
        return lt, recs, warns, first, last
    return 1, [], ["Unsupported capture format."], None, None
