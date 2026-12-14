import '../../core/network/api_client.dart';

int? decimalMinor(String raw, [int digits = 2]) {
  final value = raw.trim().replaceAll(',', '.');
  if (!RegExp('^\\d+(?:\\.\\d{1,$digits})?\$').hasMatch(value)) return null;
  final parts = value.split('.');
  final amount =
      BigInt.parse(parts[0]) * BigInt.from(10).pow(digits) +
      BigInt.parse(parts.length == 1 ? '0' : parts[1].padRight(digits, '0'));
  if (amount > BigInt.from(9007199254740991)) return null;
  return amount.toInt();
}

String minorText(int minor) =>
    '${minor ~/ 100},${(minor % 100).toString().padLeft(2, '0')}';

class DocumentLine {
  DocumentLine({
    this.name = '',
    this.lineType = 'ITEM',
    this.personId = '',
    this.quantity = '1',
    this.price = '',
    this.total = '',
    this.comment = '',
  });
  String name, lineType, personId, quantity, price, total, comment;
  int? get minor {
    final q = decimalMinor(quantity, 6);
    if (q == null || q <= 0) return null;
    if (price.trim().isEmpty) {
      return total.trim().isEmpty ? 0 : decimalMinor(total);
    }
    final p = decimalMinor(price);
    if (p == null) return null;
    final result =
        (BigInt.from(q) * BigInt.from(p) + BigInt.from(500000)) ~/
        BigInt.from(1000000);
    return result > BigInt.from(9007199254740991) ? null : result.toInt();
  }

  Map<String, Object?> dto() {
    if (minor == null) throw const ApiFailure(ApiErrorKind.validation);
    return {
      'lineType': lineType,
      if (personId.isNotEmpty) 'personId': personId,
      'name': name.trim(),
      'quantity': decimalMinor(quantity, 6)! / 1000000,
      if (price.trim().isNotEmpty) 'unitPrice': decimalMinor(price)! / 100,
      'totalAmount': minor! / 100,
      'comment': comment.trim(),
    };
  }

  Map<String, Object?> local() => {
    'name': name,
    'lineType': lineType,
    'personId': personId,
    'quantity': quantity,
    'price': price,
    'total': total,
    'comment': comment,
  };
  factory DocumentLine.local(Map v) => DocumentLine(
    name: v['name'] as String,
    lineType: v['lineType'] as String,
    personId: v['personId'] as String,
    quantity: v['quantity'] as String,
    price: v['price'] as String,
    total: v['total'] as String,
    comment: v['comment'] as String,
  );
  factory DocumentLine.server(Map v) => DocumentLine(
    name: v['name'] as String,
    lineType: v['lineType'] as String,
    personId: v['personId'] as String? ?? '',
    quantity: '${v['quantity'] ?? 1}',
    price: v['unitPrice']?.toString() ?? '',
    total: v['totalAmount']?.toString() ?? '',
    comment: v['comment'] as String? ?? '',
  );
}
