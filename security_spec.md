# Security Specification — Ricen Pedia Firestore Rules

## 1. Data Invariants
1. **Master RBAC & Admin Bootstrap**: Role `admin` tidak pernah dipercaya dari claim klien; hanya diberikan kepada `cenricen53@gmail.com` atau `ricenstuff@gmail.com` (wajib `email_verified == true`) atau dokumen terverifikasi di `/admins/{uid}`.
2. **PII Isolation (`/users/{userId}`)**: Profil pengguna berisi `email` dan `balance`. Hanya pemilik akun (`request.auth.uid == userId`) atau `isAdmin()` yang boleh membaca. Pengajuan `reseller` oleh pengguna hanya boleh membuat/memperbarui status ke `'pending'` dengan `active: false` dan `balance: 0` (tidak bisa self-approve).
3. **Public Storefront vs Protected Operations**: Katalog `packages` dapat dibaca publik untuk menampilkan etalase Robux, namun hanya `isAdmin()` yang boleh menulis/mengubah harga.
4. **Order Ownership & State Integrity (`/orders/{orderId}`)**: Pesanan baru milik pengguna wajib memiliki `userId == request.auth.uid`, `createdAt == request.time`, serta tidak dapat langsung diset `'success'` apabila metode pembayaran bukan `'Saldo Dompet'`. Terminal state (`success`, `refunded`) dikunci dari modifikasi pengguna non-admin (kecuali pengajuan komplain pertama kali).
5. **Wallet Ledger & Audit Trail**: Mutasi dompet (`/mutations`) hanya dapat dibuat dan dibaca pemilik atau admin, serta bersifat immutable bagi non-admin. Log audit (`/auditLogs`) bersifat append-only dan hanya dapat dibaca admin.
6. **Temporal Integrity & Path Hardening**: Seluruh ID dokumen harus cocok dengan `^[a-zA-Z0-9_\-]+$` (maksimal 128 karakter) dan `createdAt`/`updatedAt` wajib menggunakan `request.time`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: `CREATE /users/{uid}` oleh pengguna non-admin dengan `{ "role": "admin", "active": true }`.
2. **Self-Approve Reseller**: `UPDATE /users/{uid}` oleh pengguna dengan `{ "resellerStatus": "approved", "resellerLevel": "Gold", "active": true }`.
3. **Ghost Field / Shadow Write**: `CREATE /orders/{orderId}` menyisipkan field liar `{ "isFreeRobux": true }`.
4. **Unverified Admin Email Spoofing**: `CREATE /users/{uid}` atau akses admin menggunakan email admin dengan `request.auth.token.email_verified == false`.
5. **Order Ownership Spoofing**: `CREATE /orders/{orderId}` dengan `userId` milik pengguna lain.
6. **Order Payment Bypass**: `CREATE /orders/{orderId}` dengan `paymentChannel: "QRIS"` dan `status: "success"` oleh pelanggan.
7. **Terminal State Tampering**: `UPDATE /orders/{orderId}` oleh pelanggan mengubah `status` dari `"success"` ke `"refunded"`.
8. **PII Cross-User Read / Blanket List**: `LIST /users` atau `GET /users/{otherUid}` oleh pengguna biasa.
9. **Resource Exhaustion (1.5KB ID Poisoning)**: `CREATE /orders/{1500_char_id}` dengan ID sangat panjang.
10. **Client Timestamp Forgery**: `CREATE /orders/{orderId}` dengan `createdAt` dimundurkan ke masa lalu (bukan `request.time`).
11. **Voucher Value Tampering**: `UPDATE /vouchers/VCH-01` oleh pengguna mengubah `discountValue` atau `active`.
12. **Audit Log Deletion / Tampering**: `DELETE /auditLogs/AUD-503` oleh pengguna biasa maupun admin.
