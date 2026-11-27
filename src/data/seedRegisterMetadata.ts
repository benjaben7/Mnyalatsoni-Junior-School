export interface RegisterLearnerMetadata {
  id: string;
  fullName: string;
  assessmentNo: string;
  gender: 'Male' | 'Female' | 'Unspecified';
  residence: 'Boarder' | 'Day';
  parentPhone: string;
}

// Extracted strictly from Grade-8-learner-register_d6e63434.pdf (59 learners -> matched to Grade 7 cohort)
export const REGISTER_GRADE8_RECORDS: RegisterLearnerMetadata[] = [
  { id: 'g7_ali_masudi_salim', fullName: 'Ali Masudi Salimu', assessmentNo: 'B00357238', gender: 'Male', residence: 'Day', parentPhone: '0116003861' },
  { id: 'g7_ali_mumba_kombo', fullName: 'Ali Mumba Kombo', assessmentNo: 'B003134429', gender: 'Male', residence: 'Day', parentPhone: '0742089340' },
  { id: 'g7_amina_kambua_nde', fullName: 'Amina Kambua Ndeka', assessmentNo: 'B002649941', gender: 'Female', residence: 'Boarder', parentPhone: '0797525363' },
  { id: 'g7_arafat_alfan', fullName: 'Arafat Alfan', assessmentNo: 'B003097107', gender: 'Male', residence: 'Day', parentPhone: '0703048911' },
  { id: 'g7_athman_riziki', fullName: 'Athman Riziki', assessmentNo: 'B003287842', gender: 'Male', residence: 'Day', parentPhone: '0796936731' },
  { id: 'g7_bahati_swalehe', fullName: 'Bahati Swalehe', assessmentNo: 'B002824337', gender: 'Female', residence: 'Day', parentPhone: '0704084345' },
  { id: 'g7_blessing_martin', fullName: 'Blessing Martin', assessmentNo: 'B003141260', gender: 'Female', residence: 'Boarder', parentPhone: '0708549224' },
  { id: 'g7_david_emmanuel_k', fullName: 'David Emmanuel Kombo', assessmentNo: 'B003131185', gender: 'Male', residence: 'Day', parentPhone: '0704309803' },
  { id: 'g7_denis_malau', fullName: 'Denis Malau', assessmentNo: 'B003139664', gender: 'Male', residence: 'Day', parentPhone: '0723103958' },
  { id: 'g7_ednah_mwikali', fullName: 'Ednah Mwikali', assessmentNo: 'B002780642', gender: 'Female', residence: 'Boarder', parentPhone: '0715175171' },
  { id: 'g7_ega_magangi', fullName: 'Ega Magangi', assessmentNo: 'B003157377', gender: 'Female', residence: 'Day', parentPhone: '0742561975' },
  { id: 'g7_elisha_chitsyuny', fullName: 'Elisha Chitsyunyu', assessmentNo: 'B003112614', gender: 'Male', residence: 'Day', parentPhone: '0718895088' },
  { id: 'g7_esther_mwikali_m', fullName: 'Esther Mwikali Maithya', assessmentNo: 'B003140915', gender: 'Female', residence: 'Boarder', parentPhone: '0720266000' },
  { id: 'g7_fatuma_omar_mvum', fullName: 'Fatuma Omar Mvumbo', assessmentNo: 'B002780510', gender: 'Female', residence: 'Boarder', parentPhone: '0707199500' },
  { id: 'g7_fatuma_yawa', fullName: 'Fatuma Yawa', assessmentNo: 'B003140673', gender: 'Female', residence: 'Day', parentPhone: '0769838191' },
  { id: 'g7_grace_umazi_mang', fullName: 'Grace Umazi Mangale', assessmentNo: 'B002780692', gender: 'Female', residence: 'Boarder', parentPhone: '0707388064' },
  { id: 'g7_hassan_bakari', fullName: 'Hassan Bakari', assessmentNo: 'B003136405', gender: 'Male', residence: 'Day', parentPhone: '0742561975' },
  { id: 'g7_hassan_ndoro_dic', fullName: 'Hassan Ndoro Dick', assessmentNo: 'B003139231', gender: 'Male', residence: 'Day', parentPhone: '0706252406' },
  { id: 'g7_hemed_bakari', fullName: 'Hemed Bakari', assessmentNo: 'B003111905', gender: 'Male', residence: 'Day', parentPhone: '0759927700' },
  { id: 'g7_hosea_george', fullName: 'Hosea George', assessmentNo: 'B003312522', gender: 'Male', residence: 'Boarder', parentPhone: '0111521291' },
  { id: 'g7_ibrahim_charo', fullName: 'Ibrahim Charo', assessmentNo: 'B003112341', gender: 'Male', residence: 'Day', parentPhone: '0722719840' },
  { id: 'g7_ismail_chidzao_t', fullName: 'Ismail Chidzao Tsuma', assessmentNo: 'B003140381', gender: 'Male', residence: 'Day', parentPhone: '0701182689' },
  { id: 'g7_joseph_kyalo_mut', fullName: 'Joseph Kyalo Mutunga', assessmentNo: 'A002752350', gender: 'Male', residence: 'Boarder', parentPhone: '0714147524' },
  { id: 'g7_josephine_julius', fullName: 'Josephine Julius', assessmentNo: 'B003157346', gender: 'Female', residence: 'Day', parentPhone: '0790314428' },
  { id: 'g7_julo_bakari_dani', fullName: 'Julo Bakari Dani', assessmentNo: 'B003129739', gender: 'Male', residence: 'Day', parentPhone: '0792523374' },
  { id: 'g7_juma_masud', fullName: 'Juma Masud', assessmentNo: 'B003157270', gender: 'Male', residence: 'Day', parentPhone: '0116003861' },
  { id: 'g7_justus_mwinde', fullName: 'Justus Mwinde', assessmentNo: 'B003132039', gender: 'Male', residence: 'Day', parentPhone: '0711784826' },
  { id: 'g7_kanga_kamanza', fullName: 'Kanga Kamanza', assessmentNo: 'B003130363', gender: 'Female', residence: 'Day', parentPhone: '0119268643' },
  { id: 'g7_kelvin_nduta_boniface', fullName: 'Kelvin Nduta Boniface', assessmentNo: 'B003139433', gender: 'Male', residence: 'Day', parentPhone: '0719147211' },
  { id: 'g7_kulthum_juma', fullName: 'Kulthum Juma', assessmentNo: 'B003157643', gender: 'Female', residence: 'Boarder', parentPhone: '0715339137' },
  { id: 'g7_mbodze_mwalundem', fullName: 'Mbodze Mwalundema', assessmentNo: 'B003136960', gender: 'Female', residence: 'Day', parentPhone: '0715707954' },
  { id: 'g7_mlongo_danda_dan', fullName: 'Mlongo Danda Dani', assessmentNo: 'B003140977', gender: 'Female', residence: 'Day', parentPhone: '0731464230' },
  { id: 'g7_mohamed_omar', fullName: 'Mohamed Omar', assessmentNo: 'B006310001', gender: 'Male', residence: 'Day', parentPhone: '0714235152' },
  { id: 'g7_mumbo_tsuma', fullName: 'Mumbo Tsuma', assessmentNo: 'B003140237', gender: 'Male', residence: 'Day', parentPhone: '0726476522' },
  { id: 'g7_mwanamisi_kombo', fullName: 'Mwanamisi Kombo', assessmentNo: '', gender: 'Female', residence: 'Day', parentPhone: '0701345772' },
  { id: 'g7_mwanamisi_omar', fullName: 'Mwanamisi Omar', assessmentNo: 'B003139980', gender: 'Female', residence: 'Day', parentPhone: '0746498400' },
  { id: 'g7_mwanamisi_shee_k', fullName: 'Mwanamisi Shee Koi', assessmentNo: 'B0032780908', gender: 'Female', residence: 'Boarder', parentPhone: '0711795827' },
  { id: 'g7_mwanamvua_hamza', fullName: 'Mwanamvua Hamza', assessmentNo: 'B003128781', gender: 'Female', residence: 'Day', parentPhone: '0797573741' },
  { id: 'g7_mwanasiti_juma_s', fullName: 'Mwanasiti Juma Shee', assessmentNo: 'B002456232', gender: 'Female', residence: 'Boarder', parentPhone: '0710675530' },
  { id: 'g7_najma_rama_mnyazi', fullName: 'Najma Rama Mnyazi', assessmentNo: 'B003059074', gender: 'Female', residence: 'Boarder', parentPhone: '0715567085' },
  { id: 'g7_neema_omari_bwen', fullName: 'Neema Omari Bwengo', assessmentNo: 'B002902310', gender: 'Female', residence: 'Boarder', parentPhone: '0714485832' },
  { id: 'g7_njira_mwadiga', fullName: 'Njira Mwadiga', assessmentNo: 'B003136269', gender: 'Female', residence: 'Day', parentPhone: '0704779243' },
  { id: 'g7_nyae_ngando', fullName: 'Nyae Ngando', assessmentNo: 'B003139331', gender: 'Male', residence: 'Day', parentPhone: '0741273492' },
  { id: 'g7_nyamawi_juma', fullName: 'Nyamawi Juma', assessmentNo: 'B00330205', gender: 'Male', residence: 'Day', parentPhone: '0743115851' },
  { id: 'g7_nyamvula_mwanash', fullName: 'Nyamvula Mwanasha Jembe', assessmentNo: 'B003129270', gender: 'Female', residence: 'Day', parentPhone: '0794112969' },
  { id: 'g7_nyundo_msinda_mw', fullName: 'Nyundo Msinda Mwanzala', assessmentNo: 'B00334214', gender: 'Male', residence: 'Day', parentPhone: '0705867885' },
  { id: 'g7_peter_mwayama', fullName: 'Peter Mwayama', assessmentNo: 'B003140596', gender: 'Male', residence: 'Day', parentPhone: '0713455152' },
  { id: 'g7_priscila_mwaka_c', fullName: 'Priscila Mwaka Chabogo', assessmentNo: 'B003136711', gender: 'Female', residence: 'Day', parentPhone: '0717017953' },
  { id: 'g7_ramadhan_abdalla', fullName: 'Ramadhan Abdalla', assessmentNo: 'B003134785', gender: 'Male', residence: 'Day', parentPhone: '0748696757' },
  { id: 'g7_said_bakari_mwaf', fullName: 'Said Bakari Mwafundi', assessmentNo: 'B002902240', gender: 'Male', residence: 'Boarder', parentPhone: '0790871696' },
  { id: 'g7_said_chidundu_ts', fullName: 'Said Chidundu Tsuma', assessmentNo: 'B003140488', gender: 'Male', residence: 'Day', parentPhone: '0701182689' },
  { id: 'g7_sarah_mwero_john', fullName: 'Sarah Mwero Johnson', assessmentNo: 'B003312498', gender: 'Female', residence: 'Boarder', parentPhone: '0722629125' },
  { id: 'g7_saum_chone_mwalu', fullName: 'Saum Chone Mwalundema', assessmentNo: 'B003136841', gender: 'Female', residence: 'Day', parentPhone: '0114289091' },
  { id: 'g7_shukran_ali_boko', fullName: 'Shukran Ali Bokoko', assessmentNo: 'B002780099', gender: 'Male', residence: 'Boarder', parentPhone: '0713334478' },
  { id: 'g7_suleiman_bakari', fullName: 'Suleiman Bakari', assessmentNo: 'B003112127', gender: 'Male', residence: 'Day', parentPhone: '0759927700' },
  { id: 'g7_teresia_mwikali', fullName: 'Teresia Mwikali Musyoki', assessmentNo: 'B003312499', gender: 'Female', residence: 'Boarder', parentPhone: '0726385109' },
  { id: 'g7_umazi_ali_juma', fullName: 'Umazi Ali Juma', assessmentNo: 'B003131760', gender: 'Female', residence: 'Day', parentPhone: '0728289272' },
  { id: 'g7_yunus_masoud', fullName: 'Yunus Masoud', assessmentNo: 'B003001074', gender: 'Male', residence: 'Day', parentPhone: '0713102450' },
  { id: 'g7_zakayo_simon', fullName: 'Zakayo Simon', assessmentNo: 'B003140814', gender: 'Male', residence: 'Day', parentPhone: '0720324361' },
];

// Extracted strictly from Grade-9-learner-register_cc02d734.pdf (85 learners -> matched to Grade 8 cohort)
export const REGISTER_GRADE9_RECORDS: RegisterLearnerMetadata[] = [
  { id: 'g8_abdhalla_hassan', fullName: 'Abdhalla Hassan', assessmentNo: 'A002398529', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_agnes_gideon', fullName: 'Agnes Gideon', assessmentNo: '', gender: 'Unspecified', residence: 'Day', parentPhone: '' },
  { id: 'g8_ali_rasi', fullName: 'Ali Rasi', assessmentNo: 'B002341562', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_amani_dzombo', fullName: 'Amani Dzombo', assessmentNo: 'B005008767', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_amina_said', fullName: 'Amina Said', assessmentNo: 'A001799302', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_angel_stephen', fullName: 'Angel Stephen', assessmentNo: '', gender: 'Unspecified', residence: 'Day', parentPhone: '' },
  { id: 'g8_ann_ndunge', fullName: 'Ann Ndunge', assessmentNo: 'B001698055', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_aziza_rashid', fullName: 'Aziza Rashid', assessmentNo: 'B001683019', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_bakari_mgandi', fullName: 'Bakari Mgandi', assessmentNo: 'B001626952', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_bernard_mwendo', fullName: 'Bernard Mwendo', assessmentNo: 'A002521166', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_bilali_rashid', fullName: 'Bilali Rashid', assessmentNo: 'B005005875', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_chaka_bashishi', fullName: 'Chaka Bashishi', assessmentNo: 'B00169993040', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_chaka_mdune_julo', fullName: 'Chaka Mdune Julo', assessmentNo: 'A002336508', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_chimera_ndegwa', fullName: 'Chimera Ndegwa', assessmentNo: 'B001688551', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_chiti_tsuma', fullName: 'Chiti Tsuma', assessmentNo: 'B001688468', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_dan_wambua', fullName: 'Dan Wambua', assessmentNo: 'A001914415', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_david_mutiso', fullName: 'David Mutiso', assessmentNo: 'B002315147', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_dorcus_mutio', fullName: 'Dorcus Mutio', assessmentNo: 'A002003985', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_dzungu_ndegwa', fullName: 'Dzungu Ndegwa', assessmentNo: 'A002321605', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_elizabeth_joseph', fullName: 'Elizabeth Joseph', assessmentNo: 'A002076478', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_fatuma_charo', fullName: 'Fatuma Charo', assessmentNo: 'B002339582', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_fatuma_said', fullName: 'Fatuma Said', assessmentNo: 'B001695203', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_florence_mtungwa', fullName: 'Florence Mtungwa', assessmentNo: 'B005007642', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_grace_alex', fullName: 'Grace Alex', assessmentNo: 'B002315384', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_halima_omar', fullName: 'Halima Omar', assessmentNo: 'B001626666', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_hassan_chindoro', fullName: 'Hassan Chindoro', assessmentNo: 'B001688797', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_james_musyoka', fullName: 'James Musyoka', assessmentNo: 'A002806556', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_jefa_chiti', fullName: 'Jefa Chiti', assessmentNo: 'B002341450', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_joshua_wambua', fullName: 'Joshua Wambua', assessmentNo: 'B001675229', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_karua_mrinzi', fullName: 'Karua Mrinzi', assessmentNo: 'B001688376', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_kelvin_kyalo', fullName: 'Kelvin Kyalo', assessmentNo: 'B001692999', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_khadijah_nkomang', fullName: 'Khadijah Nkomango', assessmentNo: 'A001509724', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_kilewe_chuphi', fullName: 'Kilewe Chuphi', assessmentNo: 'B001632824', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_loyce_elijah', fullName: 'Loyce Elijah', assessmentNo: 'B005007663', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mangale_duka', fullName: 'Mangale Duka', assessmentNo: 'A002341662', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_mariam_abdhalla', fullName: 'Mariam Abdhalla', assessmentNo: 'B001675529', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mbeyu_leli', fullName: 'Mbeyu Leli', assessmentNo: 'B001693113', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mbeyu_mrinzi', fullName: 'Mbeyu Mrinzi', assessmentNo: 'A002331586', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mejumaa_jembe', fullName: 'Mejumaa Jembe', assessmentNo: 'B001697449', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mejumaa_randu', fullName: 'Mejumaa Randu', assessmentNo: 'B0016979973', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mgalla_mwadeje', fullName: 'Mgalla Mwadeje', assessmentNo: 'A002332265', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_michael_japheth', fullName: 'Michael Japheth', assessmentNo: 'A002336661', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_miraj_hamad', fullName: 'Miraj Hamad', assessmentNo: 'A001877493', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_mohammed_fumbwe', fullName: 'Mohammed Fumbwe', assessmentNo: 'A002336313', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_moses_mwayama', fullName: 'Moses Mwayama', assessmentNo: 'B001692949', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_mshenga_charo', fullName: 'Mshenga Charo', assessmentNo: 'B001688406', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwaka_mwaiwe', fullName: 'Mwaka Mwaiwe', assessmentNo: 'B005007676', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwaka_ngando', fullName: 'Mwaka Ngando', assessmentNo: 'A002331694', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwanaidi_mzaza', fullName: 'Mwanaidi Mzaza', assessmentNo: 'A002076732', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_mwanakombo_athma', fullName: 'Mwanakombo Athman', assessmentNo: 'A002076623', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_mwanakombo_hamis', fullName: 'Mwanakombo Hamisi', assessmentNo: 'A002317944', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_mwanakombo_said', fullName: 'Mwanakombo Said', assessmentNo: 'B006005699', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_mwanamvua_bakari', fullName: 'Mwanamvua Bakari', assessmentNo: 'A002318507', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwanasha_mbwana', fullName: 'Mwanasha Mbwana', assessmentNo: 'B001688668', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwanasiti_hemedi', fullName: 'Mwanasiti Hemedi', assessmentNo: 'B004898593', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwanasiti_zakari', fullName: 'Mwanasiti Zakaria', assessmentNo: 'B003063160', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwanatumu_al_ami', fullName: 'Mwanatumu Al-Amin', assessmentNo: 'A002083167', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_mwari_mwakuzirwa', fullName: 'Mwari Mwakuzirwa', assessmentNo: 'A002332216', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwari_nyondo', fullName: 'Mwari Nyondo', assessmentNo: 'B003130104', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_mwendwa_wambua', fullName: 'Mwendwa Wambua', assessmentNo: 'B001911501', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_najma_alfan', fullName: 'Najma Alfan', assessmentNo: 'B001627335', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_nassoro_omar', fullName: 'Nassoro Omar', assessmentNo: 'B001693191', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_ndegwa_mwatsitia', fullName: 'Ndegwa Mwatsitia', assessmentNo: 'A002332349', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_nuru_tsuma', fullName: 'Nuru Tsuma', assessmentNo: 'A002818199', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_nyawa_tsuma', fullName: 'Nyawa Tsuma', assessmentNo: 'A001462598', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_nzole_tsuma', fullName: 'Nzole Tsuma', assessmentNo: 'B002315184', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_paul_mtenzi', fullName: 'Paul Mtenzi', assessmentNo: 'B001675305', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_peninah_machocho', fullName: 'Peninah Machocho', assessmentNo: 'A002365176', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_peter_kioko', fullName: 'Peter Kioko', assessmentNo: 'A002318029', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_philis_kituku', fullName: 'Philis Kituku', assessmentNo: 'A001787172', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_purity_mutiso', fullName: 'Purity Mutiso', assessmentNo: 'B002317415', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_rachael_ravino', fullName: 'Rachael Ravino', assessmentNo: 'B001678567', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_rose_wambua', fullName: 'Rose Wambua', assessmentNo: 'A002521156', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_said_idd', fullName: 'Said Idd', assessmentNo: 'B001674324', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_samira_amir', fullName: 'Samira Amir', assessmentNo: 'A002076435', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_samuel_baraka', fullName: 'Samuel Baraka', assessmentNo: 'B001697610', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_saum_juma', fullName: 'Saum Juma', assessmentNo: 'A002812425', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_selina_wanza', fullName: 'Selina Wanza', assessmentNo: 'A002317266', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_shafii_omar', fullName: 'Shafii Omar', assessmentNo: 'A002338123', gender: 'Female', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_sofia_mumbua', fullName: 'Sofia Mumbua', assessmentNo: 'A002336646', gender: 'Female', residence: 'Day', parentPhone: '' },
  { id: 'g8_sudi_rashi', fullName: 'Sudi Rashi', assessmentNo: 'B002292143', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_swabri_bakari', fullName: 'Swabri Bakari', assessmentNo: 'A002076667', gender: 'Male', residence: 'Boarder', parentPhone: '' },
  { id: 'g8_tsuma_juma', fullName: 'Tsuma Juma', assessmentNo: '', gender: 'Unspecified', residence: 'Day', parentPhone: '' },
  { id: 'g8_tungwa_rama', fullName: 'Tungwa Rama', assessmentNo: 'B002315372', gender: 'Male', residence: 'Day', parentPhone: '' },
  { id: 'g8_zainabu_ali', fullName: 'Zainabu Ali', assessmentNo: 'B001697277', gender: 'Female', residence: 'Day', parentPhone: '' },
];

export const ALL_REGISTER_METADATA: RegisterLearnerMetadata[] = [
  ...REGISTER_GRADE8_RECORDS,
  ...REGISTER_GRADE9_RECORDS,
];

export const REGISTER_METADATA_BY_ID = new Map<string, RegisterLearnerMetadata>(
  ALL_REGISTER_METADATA.map((r) => [r.id, r])
);

export function normalizeNameKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function matchRegisterRecord(
  learnerId: string,
  learnerName: string
): RegisterLearnerMetadata | undefined {
  const byId = REGISTER_METADATA_BY_ID.get(learnerId);
  if (byId) return byId;

  const norm = normalizeNameKey(learnerName);
  if (!norm) return undefined;

  // Exact normalized match
  const exact = ALL_REGISTER_METADATA.find((r) => normalizeNameKey(r.fullName) === norm);
  if (exact) return exact;

  // Prefix match (for truncated merit list names like "aminakambuande" -> "aminakambuandeka")
  return ALL_REGISTER_METADATA.find(
    (r) => norm.length >= 8 && normalizeNameKey(r.fullName).startsWith(norm)
  );
}
