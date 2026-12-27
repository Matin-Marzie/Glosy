import React from 'react';
import {
    View,
    Text,
    Dimensions,
    Modal,
    Switch,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { GREEN } from '../gameConstants';
import { usePopupStyles } from './popupStyles';
import { useSoundSettings } from '@/context/SoundContext';
import { useVibrationSettings } from '@/context/VibrationContext';
import TouchableOpacity from '@/components/TouchableOpacity';
import { useColorScheme } from '@/components/useColorScheme';
import { DARK_COLORS } from '@/constants/App';
import { createThemedStyles } from '@/utils/themedStyles';

const SCREEN_WIDTH = Dimensions.get('window').width;
export default function SettingsPopup({ visible, onClose }) {
    const popupStyles = usePopupStyles();
    const styles = useStyles();
    const trackOff = useColorScheme() === 'dark' ? '#555' : '#ccc';
    // For the whole app, not only this game
    const { soundSettings, setSoundSettings } = useSoundSettings();
    const { vibrationSettings, setVibrationSettings } = useVibrationSettings();

    const setWordOfWondersVibration = (value) => {
        setVibrationSettings((prev) => ({ ...prev, wordOfWonders: value }));
    };

    return (
        <Modal
            visible={visible}
            transparent={true}
            animationType="fade"
            onRequestClose={onClose}
            statusBarTranslucent={true}
        >
            <TouchableOpacity
                style={popupStyles.overlay}
                activeOpacity={1}
                onPress={onClose}
                game="wordOfWonders"
            >
                <TouchableOpacity
                    activeOpacity={1}
                    onPress={(e) => e.stopPropagation()}
                >
                    <View style={popupStyles.popup}>
                        {/* Header */}
                        <View style={popupStyles.popupHeader}>
                            <View style={popupStyles.placeholder} />
                            <Text style={popupStyles.headerText}>SETTINGS</Text>
                            <TouchableOpacity
                                style={popupStyles.closeButton}
                                onPress={onClose}
                                game="wordOfWonders"
                            >
                                <FontAwesome5 name="times" size={popupStyles.closeButton.size} style={popupStyles.closeButton} />
                            </TouchableOpacity>
                        </View>

                        {/* Content */}
                        <View style={styles.content}>
                            <Text style={styles.sectionTitle}>Sounds</Text>
                            <View style={styles.section}>
                                <View style={styles.sectionRow}>
                                    <Text style={styles.settingLabel}>Sounds</Text>
                                    <Switch
                                        value={soundSettings.enabled}
                                        onValueChange={(enabled) => setSoundSettings({ enabled })}
                                        trackColor={{ false: trackOff, true: GREEN }}
                                        thumbColor={'#fff'}
                                    />
                                </View>
                            </View>

                            <Text style={[styles.sectionTitle, styles.sectionTitleSpaced]}>Vibration</Text>
                            <View style={styles.section}>
                                <View style={styles.sectionRow}>
                                    <Text style={[styles.settingLabel, !vibrationSettings.enabled && styles.settingLabelDisabled]}>Vibration</Text>
                                    <Switch
                                        value={vibrationSettings.wordOfWonders}
                                        onValueChange={setWordOfWondersVibration}
                                        disabled={!vibrationSettings.enabled}
                                        trackColor={{ false: trackOff, true: vibrationSettings.enabled ? GREEN : trackOff }}
                                        thumbColor={'#fff'}
                                    />
                                </View>
                            </View>
                        </View>
                    </View>
                </TouchableOpacity>
            </TouchableOpacity>
        </Modal>
    );
}

const useStyles = createThemedStyles((t) => ({
    content: {
        padding: 15,
    },
    section: {
        gap: 2,
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: t('#333', DARK_COLORS.text),
        marginBottom: 10,
    },
    sectionTitleSpaced: {
        marginTop: 15,
    },
    sectionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    settingLabel: {
        color: t('#000', DARK_COLORS.text),
    },
    settingLabelDisabled: {
        color: t('#aaa', '#666'),
    },
}));
