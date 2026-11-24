import {applyPreview,samplePreview} from '../domain/preview/model.js';
import {accountVault,failure} from './account-vault.js';

export const featurePreview=accountVault({
  table:'feature_previews',namespace:'feature-preview',initial:samplePreview,apply:applyPreview,
  invalid:'Permintaan Ruang Uji tidak valid.',
  conflict:failure(409,'Ruang Uji berubah di perangkat lain. Muat ulang data untuk melanjutkan.','preview_changed'),
  capacity:'Ruang Uji mencapai kapasitas penyimpanan. Kurangi berkas yang tidak dipakai.',
});
