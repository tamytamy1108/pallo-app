/**
 * 올릴 사진을 앨범에서 고를 때 같이 넘기는 옵션 (사진을 고르는 화면마다 펼쳐 넣어요).
 * 아이폰 사진 앱이 HEIC 를 JPEG 로 바꿔 넘겨줘요 — expo-image-picker 기본값(current)은 HEIC 를 그대로 줘서,
 * 서버(JPEG · PNG 만 읽어요)에 그대로 가면 실패해요. 올릴 때 lib/upload-photo 가 한 번 더 맞추지만,
 * 그 모듈이 없는 옛 빌드에서도 아이폰 사진이 올라가게 해요. 안드로이드는 quality < 1 이면 이미 JPEG 로 줘요.
 */
import { UIImagePickerPreferredAssetRepresentationMode, type ImagePickerOptions } from 'expo-image-picker';

export const UPLOAD_PICK_OPTIONS: ImagePickerOptions = {
  preferredAssetRepresentationMode: UIImagePickerPreferredAssetRepresentationMode.Compatible,
};
