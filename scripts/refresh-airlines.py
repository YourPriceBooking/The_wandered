#!/usr/bin/env python3
"""Build a static passenger airline index with Python 3, without API keys.

Source adapted from OpenTravelData, CC BY 4.0
https://github.com/opentraveldata/opentraveldata#licensing
https://creativecommons.org/licenses/by/4.0/

Run with an optional path to a local copy of the pinned source CSV.
Writes JSON to stdout. No directory service is used in the browser.
"""

import argparse
import csv
import hashlib
import io
import json
import re
import sys
import unicodedata
import urllib.request
from collections import defaultdict
from pathlib import Path

REVISION = "b047f22027815ebc75c0f201e9e7cead4952e595"
SOURCE = (
    "https://raw.githubusercontent.com/opentraveldata/opentraveldata/"
    + REVISION + "/opentraveldata/optd_airline_best_known_so_far.csv"
)
SHA256 = "ac3dba65a20c42e6d63e7b5d8739efc2bba5e7c82e5eac94b7a7a189b5cc5251"

# Reviewed passenger operators, including regional and charter carriers.
# OPTD's empty type also covers cargo airlines, IT providers and retired codes.
# Match by ICAO where possible because two airlines can share an IATA code.
# Countries are based on Wikidata P17 matches by P229 + P230 (CC0),
# with editorial corrections for missing values and overseas territories.
# https://www.wikidata.org/wiki/Wikidata:Licensing
MARKETS = """
Afghanistan: AFG KMF
Algeria: DAH DTH
Angola: DTA
Anguilla: AXL
Antigua and Barbuda: GAO
Argentina: ANS ARG JES LDE
Armenia: AMW FIE SHS
Aruba: ARU
Australia: ANO ATM FC FP GD HK HND JST JTE LZ QFA RXA SH SKP UTY VOZ
Austria: AUA EJU
Azerbaijan: AHY
Bahrain: GFA
Bangladesh: AWA BBC NVQ UBG
Belarus: BRU
Belgium: BEL JAF
Belize: MYD TOS
Bermuda: BMA
Bhutan: BTN DRK
Bolivia: BOV ECO
Botswana: BOT
Brazil: AZU GLO TAM
Brunei: RBA
Bulgaria: BGH BUC LZB VAW
Burkina Faso: VBW
Cambodia: KHV KME KTC SWM
Cameroon: CRC
Canada: 0N ACA AIE AKK AKT ANT BLS CAV CRQ FLE GLR JBA JZA KBA LSJ NRL NWL PCO PLR POE PSC PVL ROU TIN TLK TSC WEN WJA WSG YB
Cape Verde: KGF TCV
Cayman Islands: CAY
Chile: DAP JAT LAN LXP SKU
China: CBG CBJ CCA CDC CDG CES CGH CGN CGZ CHB CHH CJX CQH CQN CSC CSH CSN CSZ CUA CXA DKH EPA FZA GCR GDC HBH HXA JYH KNA LKE NMG OKA OTC QDA RLH SNG TBA UEA YZR
Colombia: ARE AVA AVR EFY JEC NSE RPB
Cook Islands: RAR
Costa Rica: CRG LRC LRS VOC
Croatia: CTN TDR
Cuba: CUB
Curaçao: DVR
Cyprus: CYF CYP
Czech Republic: TVS VAA
Democratic Republic of the Congo: DBP DRC
Denmark: DTR FXT MMD NFA SUS VKG
Denmark, Norway, Sweden: SAS
Djibouti: DAO DJU
Dominican Republic: CEY DWI PSV
Ecuador: GLG LNE
Egypt: LMU MSC MSR NIA NMA RBG
El Salvador: TAI
Equatorial Guinea: CEL CRA
Estonia: MBU
Eswatini: SZL
Ethiopia: ETH NAE
Faroe Islands: FLI
Fiji: FJI
Finland: FCM FIN
France: AFR AIA CCM CLG CRL DJT EWR FBU FPO FTR FWI HLI HOP REU RIV SBU SPM TJT TVF
French Polynesia: NTR THT VTA
Gabon: ABS
Georgia: TGZ
Germany: AWU CFG DLH EWG GER HHN LHX OCN SDR TUI
Ghana: AFW DIG
Greece: AEE BBG MAR OAL SEH
Greenland: GRL
Guatemala: GUG TGU
Guernsey: AUR
Haiti: KSZ
Honduras: NSO OMT
Hong Kong: CPA CRK HGB HKE
Hungary: BPS TVL WZZ
Iceland: ABD ICE
India: AIC AKJ AXB GOA IGO IOA LLR SDG
Indonesia: AWQ BTK CTV FHS GIA LKN LNI PAS SJV SJY TGN TNU WON
Iran: IRA IRB IRC IRG IRM KIS QFZ QSM TBZ
Iraq: IAW
Ireland: BCY EIN RYR
Israel: AIZ ELY ERO HFA ISR
Italy: AEZ DLA ITY NOS SWU
Ivory Coast: VRE
Japan: ADO AHX AKX ANA APJ BV FDA IBX JAC JAL JJP JTA NTH ORC SFJ SJO SKY SNJ TZP
Jordan: JAV RJA
Kazakhstan: AYN KZR QAZ VSV
Kenya: ALW AXK FDT JBW JMA KQA SEW XAK XLK
Kiribati: AKL
Kuwait: JZR KAC
Kyrgyzstan: AVJ
Laos: LAO LLL LXW
Latvia: BTI
Lebanon: MEA
Libya: AAW BRQ LAA LWA MNS TLR
Lithuania: DNU NVD
Luxembourg: LGL
Macao: AMU
Madagascar: MGY
Malawi: MWI
Malaysia: AXM BVT FFM MAS MWG MXD XAX
Maldives: DQA MAV VQI
Mali: FML
Malta: AAE CXI EWL GJM KMM LWG MAY MLH SEU WMT
Mauritania: MAI
Mauritius: MAU
Mexico: AMX LCT MXA RFD SLI VIV VOI
Moldova: FIA
Monaco: MCM MCR
Mongolia: MGL MML MNG
Montenegro: MNE
Montserrat: MNT
Morocco: MAC RAM RXP
Mozambique: LAM
Myanmar: KBZ MMA MYP RTL UBA
Namibia: FLN
Nauru: RON
Nepal: BHA HIM NYT RNA SHA
Netherlands: CND KLC KLM PNX TFL TRA
New Caledonia: ACI TPC
New Zealand: ANZ CVA SDA ZU
Nigeria: APK ARA FVJ GWG IAN NGL NUA RAN XEJ
North Korea: KOR
Norway: NOZ WIF
Oman: OMA OMS
Pakistan: ABQ FJL PIA SEP SIF
Panama: CMP PST
Papua New Guinea: ANG TOK
Paraguay: AZP LAP
Peru: AMP AND JAP LPE SKX SRU
Philippines: APG CEB GAP PAL RYL SGD SRQ
Poland: ENT LOT RYS TVP
Portugal: HFY MMZ OBS PGA RVP RZO SAT TAP WHT WPT
Puerto Rico: VES WAF
Qatar: QTR
Republic of the Congo: EKA TSG
Romania: AWG DNA FOE HYS KRP ROT SEK
Russia: AFL AUL AZO AZV DRU GZP IAE KAR KMA LLM NWS PBD RKA RLU RWZ SBI SDM SHU SSF SSJ SVR SYL TYA UTA
Rwanda: RWD
Samoa: PAO
Saudi Arabia: DSB FAD KNE RXI SVA
Senegal: GTS SZN
Serbia: ASL
Seychelles: SEY
Singapore: SIA TGW
Sint Maarten: WIA
Slovakia: TVQ
Slovenia: AEH APP
Solomon Islands: SOL
Somalia: SMK
South Africa: FDR GBB KEM LNK SAA SFR
South Korea: ABL APZ ASV EOK ESR JJA JNA KAL PTA TWB XUM
Spain: AEA ANE CNF EVE IBB IBE IBS LVL PLM PUE SWT VLG VOE WFL
Sri Lanka: ALK CIN EXV
Sudan: BDR SUD TQQ
Suriname: EDR SLM
Sweden: APF BLX BRX NSZ
Switzerland: CSW EDW EZS IMX OAW PEV SWR
Syria: SYR
São Tomé and Príncipe: STP
Taiwan: CAL EVA MDA SJX TTW UIA
Tajikistan: SMR TJK
Tanzania: ATC AUK CSV PRF REG TAN
Thailand: AIQ BKP NOK TAX THA TLM TVJ
The Bahamas: BHS SOA WST
Togo: SKK
Trinidad and Tobago: BWA
Tunisia: LBT TAR TUX
Turkey: CAI FHY PGT SXS THY TKJ TWI
Turkmenistan: TUA
Turks and Caicos Islands: CXE IWY
Uganda: EGU UGD XAU
Ukraine: SQP UTN
United Arab Emirates: ABY ADY ETD FDB RJD UAE
United Kingdom: AWC BAW CFE EFW EXS EZY LOG LYD RUK TOM VIR WUK
United States: AAL AAY ASA ASH AWI AZY BLK BMJ BRG BTQ DAL EAL EDV EIX ENY FDY FFT GJS GPD GUN HPK I4 IAR J5 JBU JIA JN JSX KAP KEN KFS LYM MHO MLA MXY NCR NEA OAE PDT QXE RLA RNE RPA RYA SBS SCE SCX SKW SWA TQN TUD UAL UCA VTE VTS VXP WAV WRF X4
Uzbekistan: AUV MFX QNT UZB UZS
Vanuatu: AVN
Venezuela: ETR GAL LER ROI RUC VCV
Vietnam: BAV HVN PIC SPQ VAG VFC VJC
Yemen: IYE QFF
Zambia: AZB PFZ
Zimbabwe: AZW FJW
"""

# Additional Wikidata carriers and code corrections absent from this snapshot.
EXTRA = [
    ("2S", "STW", "Southwind Airlines", "Turkey"),
    ("4M", "MGH", "Mavi Gök Airlines", "Turkey"),
    ("4T", "WEW", "Rise Air", "Canada"),
    ("6G", "RER", "Aeroregional", "Ecuador"),
    ("7Z", "EZR", "Z Air", "Curaçao"),
    ("DO", "SHH", "SKYhigh Dominicana", "Dominican Republic"),
    ("H7", "HYM", "HiSky", "Moldova"),
    ("HN", "HST", "Heston Airlines", "Lithuania"),
    ("IS", "SHI", "Sepehran Airlines", "Iran"),
    ("IV", "GPX", "GP Aviation", "Bulgaria"),
    ("OG", "OGN", "Originair", "New Zealand"),
    ("OJ", "NYX", "Nyxair", "Estonia"),
    ("UD", "UBD", "UR Airlines", "Iraq"),
    ("UQ", "CUH", "Urumqi Air", "China"),
    ("US", "USA", "Silk Avia", "Uzbekistan"),
    ("YI", "OYA", "Fly OYA", "Libya"),
    ("YS", "FLZ", "Flightlink", "Tanzania"),
    ("ZO", "IZG", "Zagros Airlines", "Iran"),
]
# Do not reuse assigned codes for unrelated operators (e.g. RLA, AKK).
ICAO = {"FP": "FRE", "ZU": "SAV", "RLA": "WSN", "AKK": "", "ERO": "", "EIX": ""}
IATA = {"RTL": "ST", "BRX": "TF", "NTH": "", "KBA": "4K"}

# Recognizable consumer names, alternate spellings and former brands.
# Hawaiian uses Alaska flight numbers since April 2026. Asiana flights
# moved to Korean Air flight numbers in December 2026.
NAMES = {
    "AMX": "Aeroméxico",
    "DTA": "TAAG Angola Airlines", "DSB": "Air Arabia Dammam",
    "ERO": "Sun d’Or", "GD": "Nexus Airlines",
    "GLO": "GOL Linhas Aéreas", "HKE": "HK Express", "JTE": "National Jet Express",
    "J5": "Alaska Seaplanes", "LHX": "Lufthansa City Airlines", "MGL": "MIAT Mongolian Airlines",
    "NMA": "FlyPlus Airlines", "NOZ": "Norwegian Air Shuttle", "NSZ": "Norwegian Air Sweden",
    "NUA": "United Nigeria Airlines", "OBS": "Iberojet Portugal", "SFR": "FlySafair",
    "SCX": "Sun Country Airlines", "VIV": "Viva Aerobus", "VOC": "Volaris Costa Rica",
    "VTS": "Everts Air",
}
ALIASES = {
    "BRX": "BRA DC", "NTH": "HAC", "2U": "Sundor",
    "AAL": "American Eagle", "ACA": "Air Canada Express", "AFL": "Аэрофлот",
    "AIC": "Vistara", "ALK": "Sri Lankan Airlines", "AMX": "Aero Mexico",
    "ANA": "All Nippon Airlines", "ASA": "Hawaiian Airlines HA HAL",
    "BAW": "British Air", "BBC": "Biman",
    "CAL": "中華航空", "CCA": "中国国际航空", "CES": "中国东方航空",
    "CPA": "國泰航空", "CSN": "中国南方航空", "DAL": "Delta Airlines Delta Connection",
    "DLH": "Deutsche Lufthansa", "DTA": "TAAG", "DTH": "Tassili Airlines",
    "EIN": "AerLingus", "EZY": "Easy Jet", "FDY": "Southern Airways",
    "FIN": "Fin Air", "GD": "Aviair", "GLO": "Gol Transportes Aéreos",
    "HKE": "Hong Kong Express Airways", "IBS": "IberiaExpress",
    "ITY": "Alitalia", "JAL": "日本航空", "JBU": "Jet Blue Airways",
    "JTE": "Cobham Aviation Services Australia", "KAL": "Asiana Airlines OZ AAR 대한항공",
    "KLM": "Royal Dutch Airlines", "LAN": "LATAM Airlines LAN Airlines",
    "LOT": "Polskie Linie Lotnicze", "LYM": "Denver Air Connection",
    "MAS": "Malaysian Airlines", "MSR": "Egypt Air", "NMA": "Nesma Airlines",
    "PAL": "Philippines Airlines", "QFA": "Qantas Airways", "QTR": "Qatar Air",
    "RTL": "Yangon Airways", "RYR": "Ryan Air", "SAS": "Scandinavian Airlines System",
    "SIA": "Singapore Air", "SQP": "Sky Up Скайап",
    "SVA": "Saudi Arabian Airlines", "SWA": "South West Airlines",
    "SWR": "Swissair", "TAM": "TAM Airlines", "TAP": "TAP Portugal",
    "THY": "Türk Hava Yolları", "TWB": "T'way Air", "UAL": "United Express",
    "UAE": "Emirates Airlines", "VIV": "VivaAerobus", "VJC": "Vietjet",
    "VLG": "Vueling Airlines", "WJA": "West Jet", "WZZ": "WizzAir Візз Ейр",
    "RXA": "Rex Airlines",
}

# Legitimately shared IATA codes must be disambiguated by ICAO and name.
SHARED = {
    "4K": {"SMK", "KBA"},
    "H7": {"EGU", "HYM"},
    "IV": {"DJU", "GPX"},
    "Q9": {"GWG", "LSJ"},
    "WV": {"FLN", "RVP"},
    "XU": {"AXK", "XUM"},
}


# Operator pages confirmed in provider directories or by direct checks.
# Keep these allowlists separate from carrier identities. New operators
# have flight number and route search until a specific board is confirmed.
FLIGHTAWARE = set('''
AAE AAL AAY ABD ABL ABQ ABY ACA ACI ADO ADY AEA AEE AEH AEZ AFG AFL AFR AHY AIC AIE AIQ AKJ AKT
AKX ALK AMU AMW AMX ANA ANE ANG ANS ANT ANZ APG APJ APK APP APZ ARA ARE ARG ASA ASH ASL ASV ATC
AUA AUL AUR AUV AVA AVJ AVR AWA AWC AWG AWI AWQ AXB AXL AXM AYN AZB AZO AZU AZV AZW AZY BAW BBC
BBG BCY BDR BEL BHS BKP BLK BLS BLX BMJ BOV BRQ BRU BRX BTI BTK BWA CAI CAL CAV CAY CBG CBJ CCA
CCM CDC CDG CEB CEL CES CEY CFE CFG CGH CGN CGZ CHB CHH CIN CJX CLG CMP CND CNF CPA CQH CQN CRK
CRL CSC CSH CSN CSW CSZ CTN CTV CUA CUH CXA CXE CXI CYP DAH DAL DAP DJT DJU DKH DLA DLH DNU DQA
DRC DSB DTA DTH DTR DVR DWI EAL ECO EDV EDW EFW EFY EIN EJU EKA ENT ENY EOK EPA ESR ETD ETH ETR
EVA EVE EWG EWL EXS EZR EZS EZY FAD FBU FCM FDB FDR FDY FFM FFT FHY FIA FIE FIN FJI FJL FJW FLE
FLI FLZ FOE FPO FVJ FWI FZA GAL GAP GBB GCR GDC GFA GIA GJS GLG GLO GOA GPD GPX GRL GUG GWG HBH
HFA HGB HKE HOP HST HVN HXA HYM HYS IAE IAW IBB IBE IBS ICE IGO IRB IRM ISR ITY IWY IYE JAF JAL
JAP JAT JBU JEC JES JIA JJA JJP JMA JNA JST JSX JTA JTE JYH JZA JZR KAC KAL KAP KBA KEM KFS KGF
KHV KIS KLC KLM KMA KME KMF KMM KNA KNE KQA KSZ KTC KZR LAM LAN LAO LAP LBT LCT LER LGL LHX LKE
LLM LLR LMU LNE LNI LNK LOG LOT LPE LRC LRS LSJ LVL LWG LXP LYM LZB MAC MAI MAR MAS MAU MBU MEA
MFX MGL MHO MLA MLH MMA MMD MML MNS MSC MSR MWI MXA MXD MXY NCR NGL NIA NMA NOK NOS NOZ NRL NSE
NSO NSZ NUA NWS NYX OAE OAL OAW OBS OCN OKA OMA OMS OTC PAL PAS PBD PCO PDT PEV PFZ PGA PGT PIA
PIC PLM POE PRF PSC PST PSV PTA PUE PVL QAZ QDA QFA QNT QSM QTR QXE RAM RBA RBG RER REU RFD RJA
RLH ROT ROU RPA RPB RUK RVP RWD RWZ RXI RXP RYR RYS RZO SAA SAS SAT SAV SBI SBU SCE SCX SDM SDR
SEH SEP SEU SEW SFR SHH SHI SHS SHU SIA SIF SJO SJV SJX SKK SKU SKW SKX SKY SLI SLM SMR SNG SPQ
SRQ SSF STP STW SVA SVR SWA SWR SWU SXS SYR SZN TAI TAM TAN TAP TAR TAX TBA TBZ TCV TFL TGU TGW
TGZ THA THT THY TJK TKJ TLM TNU TOM TQN TRA TSC TSG TTW TUA TUI TUX TVF TVJ TVL TVP TVQ TVS TWB
TYA TZP UAE UAL UBA UBD UBG UCA UEA UGD USA UTA UTN UZB UZS VAG VAW VBW VCV VIR VIV VJC VKG VLG
VOC VOE VOI VOZ VRE VSV VTA VTE VTS VXP WAF WEN WFL WIA WIF WJA WMT WPT WSG WSN WST WUK WZZ XAK
XAU XAX YZR
'''.split())
RADAR_PAIR = set('''
0V-VFC 2I-SRU 2M-MYD 2T-BMA 3C-CVA 3J-JBW 3T-TQQ 4A-AMP 4B-BTQ 4F-FDT 4G-GZP 4K-SMK 4M-MGH 4O-MNE
4R-SEK 4T-WEW 4U-XEJ 4W-WAV 5A-LXW 5K-HFY 5L-GAO 5M-MNT 5R-RUC 6J-SNJ 6R-DRU 7E-AWU 7G-SFJ 7I-TLR
7R-RLU 7S-RYA 7Y-MYP 8D-EXV 8E-BRG 8H-BGH 8N-REG 8R-AIA 8T-TIN 8U-AAW 8W-EDR 9D-NMG 9M-GLR 9N-TOS
9V-ROI 9Y-NAE AE-MDA AG-ARU AW-AFW B3-BTN B7-UIA BB-SBS BP-BOT BU-DBP C3-TDR C8-CRA CG-TOK CQ-CSV
CU-CUB D3-DAO DH-QFF DN-DNA EJ-NEA EO-KAR EP-IRC EZ-SUS F2-XLK FP-FRE FW-IBX GP-RIV GV-GUN GW-CRG
GZ-RAR H5-OMT H6-BUC H9-HIM HM-SEY HP-APF HR-HHN HS-HLI HW-NWL I7-IOA IE-SOL IK-AKL IL-TGN IN-LKN
IR-IRA IW-WON IZ-AIZ J3-PLR J7-ABS J8-BVT JC-JAC JH-FDA JS-KOR K7-KBZ KB-DRK KV-SSJ LK-LLL LN-LAA
LY-ELY M0-MNG M5-KEN ML-FML MW-MAY MZ-AHX N9-SHA NF-AVN NM-NTR NR-MAV OC-ORC OG-OGN OI-HND OL-PAO
ON-RON OP-DIG PI-RKA PJ-SPM PL-SOA PQ-SQP QC-CRC QH-BAV QI-IAN QM-MCR QN-SKP QQ-UTY R2-GTS R3-SYL
R4-RAN R5-JAV RA-RNA RE-GJM RG-RJD RN-SZL RP-BPS RW-RYL S5-SDG SD-SUD SJ-SJY ST-RTL T7-TJT TI-TWI
TL-ANO TY-TPC U4-BHA U8-CYF UI-AUK V3-KRP V4-VES V9-VAA VP-VQI VQ-NVQ W2-FXT WI-WHT WT-SWT WV-FLN
X9-NVD XM-IMX XO-SGD XU-AXK YI-OYA YL-LWA YN-CRQ YO-MCM YT-NYT YU-MMZ ZA-SWM ZD-EWR ZL-RXA ZO-IZG
ZP-AZP ZQ-GER
'''.split())
RADAR_ICAO = set('''
ALW ATM EGU FHS FTR HPK IAR JBA LYD MGY NFA NTH PNX QFZ SDA TLK TUD WRF XUM
'''.split())


def board_type(iata, icao):
    if icao in FLIGHTAWARE:
        return "aware"
    if f"{iata}-{icao}" in RADAR_PAIR:
        return "radar"
    if icao in RADAR_ICAO:
        return "icao"
    return ""


def read_source(path):
    if path:
        data = path.read_bytes()
    else:
        with urllib.request.urlopen(SOURCE, timeout=45) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != SHA256:
        raise ValueError("Unexpected OPTD snapshot. Review carrier and code changes first.")
    return csv.DictReader(io.StringIO(data.decode("utf-8")), delimiter="^")


def build(source):
    markets = {}
    for line in MARKETS.strip().splitlines():
        market, codes = line.split(": ")
        for code in codes.split():
            if code in markets:
                raise ValueError(f"Duplicate market for {code}")
            markets[code] = market
    records = []
    for row in source:
        if row["validity_to"] or row["type"] not in ("", "P", "PC", "PT"):
            continue
        iata, icao = row["2char_code"], row["3char_code"]
        code = icao or iata
        if code not in markets:
            continue
        records.append((IATA.get(code, iata), ICAO.get(code, icao),
                        NAMES.get(code, row["name"]), markets.pop(code)))
    if markets:
        raise ValueError(f"Missing reviewed carriers: {list(markets)}")

    output = []
    operators = set()
    by_iata = defaultdict(set)
    for iata, icao, name, country in records + EXTRA:
        code = icao or iata
        if not code or code in operators or not name or not country:
            raise ValueError(f"Invalid or duplicate operator {code}")
        if iata and not re.fullmatch("[A-Z0-9]{2}", iata):
            raise ValueError(f"Invalid IATA code {iata}")
        if icao and not re.fullmatch("[A-Z]{3}", icao):
            raise ValueError(f"Invalid ICAO code {icao}")
        if iata:
            by_iata[iata].add(icao)
        operators.add(code)
        output.append([iata, icao, name, country, ALIASES.get(code, ""), board_type(iata, icao)])
    shared = {k: v for k, v in by_iata.items() if len(v) > 1}
    if shared != SHARED:
        raise ValueError(f"Review shared IATA codes: {shared}")

    def sort_key(record):
        name = unicodedata.normalize("NFKD", record[2].casefold())
        return "".join(c for c in name if not unicodedata.combining(c)), record[1]

    return sorted(output, key=sort_key)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", nargs="?", type=Path)
    rows = build(read_source(parser.parse_args().csv))
    json.dump(rows, sys.stdout, ensure_ascii=False, separators=(",", ":"))
    print()
