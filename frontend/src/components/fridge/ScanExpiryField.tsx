import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ColorTheme } from '@/constants/Colors';
import type { ConfirmedExpiry } from '@/hooks/useIngredientScanner';
import { formatThaiDateOnly, labelDate } from '@/utils/localDate';

const dateFields = [
  { label: 'วัน', placeholder: 'วว', maxLength: 2 },
  { label: 'เดือน', placeholder: 'ดด', maxLength: 2 },
  { label: 'ปี พ.ศ. หรือ ค.ศ.', placeholder: 'ปปปป', maxLength: 4 },
];

interface Props {
  colors: ColorTheme;
  estimate: string;
  confirmed: ConfirmedExpiry | null;
  onConfirm: (value: ConfirmedExpiry | null) => void;
}

export function ScanExpiryField({ colors, estimate, confirmed, onConfirm }: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [dateParts, setDateParts] = useState(['', '', '']);
  const [error, setError] = useState(false);
  const [previousDate, setPreviousDate] = useState<ConfirmedExpiry | null>(null);
  const displayedDate = formatThaiDateOnly(confirmed?.date ?? estimate);
  const dateDescription = confirmed?.source === 'label'
    ? 'วันที่จากฉลาก'
    : confirmed?.source === 'estimate' ? 'ยืนยันใช้วันที่ประมาณแล้ว' : 'วันที่ประมาณ · ตรวจฉลากก่อนบันทึก';

  function confirmLabelDate() {
    const [day, month, year] = dateParts;
    const date = labelDate(day, month, year);
    if (!date) {
      setError(true);
      return;
    }
    onConfirm({ date, source: 'label' });
    setIsEditing(false);
  }

  return (
    <View style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.background }]}>
      <Text style={[styles.label, { color: colors.text }]}>วันหมดอายุ</Text>
      <View accessibilityLiveRegion="polite">
        {displayedDate ? (
          <View style={styles.dateSummary}>
            <Text style={[styles.dateValue, { color: colors.text }]}>{displayedDate}</Text>
            <Text style={{ color: colors.textMuted }}>{dateDescription}</Text>
          </View>
        ) : (
          <Text style={{ color: colors.textMuted }}>เลือกวันที่ที่พิมพ์บนฉลากสินค้า</Text>
        )}
      </View>
      {!isEditing && (
        <Pressable accessibilityRole="button" style={[styles.button, { borderColor: colors.border }]} onPress={() => {
          if (confirmed?.source === 'label') {
            const [year, month, day] = confirmed.date.split('-');
            setDateParts([day, month, year]);
          }
          setPreviousDate(confirmed);
          onConfirm(null);
          setError(false);
          setIsEditing(true);
        }}>
          <Text style={[styles.label, { color: colors.text }]}>เลือกวันที่จากฉลาก</Text>
        </Pressable>
      )}
      {isEditing && (
        <View style={styles.dateSummary}>
          <View style={styles.fields}>
            {dateFields.map(({ label, placeholder, maxLength }, index) => (
              <View key={label} style={styles.field}>
                <Text style={{ color: colors.textMuted }}>{label}</Text>
                <TextInput
                  accessibilityLabel={label}
                  autoFocus={index === 0}
                  keyboardType="number-pad"
                  maxLength={maxLength}
                  placeholder={placeholder}
                  placeholderTextColor={colors.textMuted}
                  value={dateParts[index]}
                  onChangeText={(value) => {
                    const digits = value.replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50)).replace(/\D/g, '');
                    setDateParts((parts) => parts.map((part, position) => position === index ? digits : part));
                    setError(false);
                  }}
                  style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                />
              </View>
            ))}
          </View>
          {error && <Text accessibilityRole="alert" style={{ color: colors.notificationText }}>กรอกวัน เดือน และปีตามฉลากให้ถูกต้อง</Text>}
          <Pressable accessibilityRole="button" style={[styles.button, { borderColor: colors.border }]} onPress={confirmLabelDate}>
            <Text style={[styles.label, { color: colors.text }]}>ยืนยันวันที่จากฉลาก</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.cancel} onPress={() => {
            onConfirm(previousDate);
            setIsEditing(false);
          }}>
            <Text style={{ color: colors.textMuted }}>ยกเลิกการเลือกวันที่</Text>
          </Pressable>
        </View>
      )}
      {!!estimate && confirmed?.source !== 'estimate' && (
        <Pressable accessibilityRole="button" style={[styles.button, { borderColor: colors.border }]} onPress={() => {
          onConfirm({ date: estimate, source: 'estimate' });
          setIsEditing(false);
        }}>
          <Text style={[styles.label, { color: colors.text }]}>ใช้วันที่ประมาณ</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  label: { fontSize: 14, fontWeight: '700' },
  dateSummary: { gap: 8 },
  dateValue: { fontSize: 16, fontWeight: '700' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { flexGrow: 1, minWidth: 64, gap: 4 },
  input: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, minHeight: 48, fontSize: 15 },
  button: { minHeight: 48, borderWidth: 1, borderRadius: 10, justifyContent: 'center', paddingHorizontal: 12 },
  cancel: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
});
