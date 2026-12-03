import Foundation

enum Config {
    // Cheie nouă: adresele IP salvate înainte (de la o rețea veche) nu mai contează.
    private static let cheieServer = "scorer.adresaServer.v2"

    /// Adresa scrisă în Info.plist, folosită până când utilizatorul pune alta.
    private static var adresaImplicita: String {
        let dinPlist = Bundle.main.object(forInfoDictionaryKey: "ScorerApiURL") as? String
        return dinPlist?.isEmpty == false ? dinPlist! : "http://127.0.0.1:3000"
    }

    /// Adresa curentă, ca text — se poate schimba din aplicație, fără recompilare.
    ///
    /// Simulatorul ajunge la Mac prin `127.0.0.1`; „localhost” nu merge, pentru
    /// că se rezolvă la `::1`, adică loopback-ul dispozitivului simulat.
    /// Un iPhone real are nevoie de adresa Mac-ului din rețea, care se schimbă
    /// la fiecare rețea — de aceea e o setare, nu o constantă.
    static var textServer: String {
        get {
            #if DEBUG
            return UserDefaults.standard.string(forKey: cheieServer) ?? adresaImplicita
            #else
            // În App Store se folosește doar adresa din Info.plist: o adresă
            // schimbată de cineva (sau rămasă din teste) nu are efect.
            return adresaImplicita
            #endif
        }
        set {
            let curatat = newValue.trimmingCharacters(in: .whitespacesAndNewlines)
            if curatat.isEmpty {
                UserDefaults.standard.removeObject(forKey: cheieServer)
            } else {
                UserDefaults.standard.set(curatat, forKey: cheieServer)
            }
        }
    }

    static var urlBaza: URL {
        normalizeaza(textServer) ?? URL(string: "http://127.0.0.1:3000")!
    }

    /// Acceptă și „192.168.1.5:3000”, fără schemă, ca să nu fie nevoie de precizie.
    static func normalizeaza(_ text: String) -> URL? {
        var curatat = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !curatat.isEmpty else { return nil }
        if !curatat.contains("://") { curatat = "http://" + curatat }
        while curatat.hasSuffix("/") { curatat.removeLast() }
        guard let url = URL(string: curatat), url.host != nil else { return nil }
        return url
    }

    /// Adresa publică a site-ului, din Info.plist (`ScorerSiteURL`): linkurile
    /// trimise prietenilor și panoul web. Înainte era scrisă de mână în trei
    /// locuri, care ar fi rămas pe adresa veche după mutarea pe domeniul final.
    static var urlSite: URL {
        let dinPlist = Bundle.main.object(forInfoDictionaryKey: "ScorerSiteURL") as? String
        return dinPlist.flatMap(normalizeaza) ?? URL(string: "https://eterenuri.vercel.app")!
    }

    /// O pagină a site-ului: `Config.urlSite(cale: "dashboard/business")`.
    static func urlSite(cale: String) -> URL {
        urlSite.appending(path: cale)
    }

    /// Pozele încărcate în aplicație vin ca „/api/poze/…”, deci au nevoie de gazdă.
    static func urlPoza(_ cale: String) -> URL? {
        if cale.hasPrefix("http") { return URL(string: cale) }
        return URL(string: cale, relativeTo: urlBaza)
    }
}
