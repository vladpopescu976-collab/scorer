import SwiftUI

struct CautaTerenuriView: View {
    /// Venită din „Acasă”: un sport ales sau cererea de a deschide filtrele.
    var cerere: Binding<CerereCautare?> = .constant(nil)

    @State private var terenuri: [Teren] = []
    @State private var seIncarca = true
    @State private var eroare: String?

    @State private var oras = ""
    @State private var sportAles: Sport?
    /// Dimensiunile alese („5+1”…), doar pentru sportul ales.
    @State private var dimensiuni: Set<String> = []
    @State private var pretMax: Double = 0
    @State private var ziAleasa: Date?
    @State private var oraDeLa: Int?
    @State private var durataOre = 1
    @State private var arataFiltre = false
    @State private var derulat = false

    private var filtreActive: Int {
        [!oras.isEmpty, pretMax > 0, ziAleasa != nil, sportAles != nil, oraDeLa != nil, !dimensiuni.isEmpty]
            .filter { $0 }.count
    }

    var body: some View {
        ZStack {
            Tema.fundal.ignoresSafeArea()
            continut
        }
        .navigationTitle("Caută")
        .navigationBarTitleDisplayMode(.inline)
        .faraTitluSus()
        .toolbar { ElementSimplu(placement: .topBarTrailing) { ButonCont() } }
        .navigationDestination(for: String.self) { DetaliuTerenView(terenId: $0) }
        .sheet(isPresented: $arataFiltre) {
            NavigationStack {
                FiltreView(
                    oras: $oras,
                    sportAles: $sportAles,
                    dimensiuni: $dimensiuni,
                    pretMax: $pretMax,
                    ziAleasa: $ziAleasa,
                    oraDeLa: $oraDeLa,
                    durataOre: $durataOre
                ) { Task { await incarca() } }
            }
            .presentationDetents([.large])
        }
        .refreshable { await incarca() }
        .onChange(of: cerere.wrappedValue) { _, noua in
            guard let noua else { return }
            aplica(noua)
        }
        .task {
            if let noua = cerere.wrappedValue {
                aplica(noua)
                return
            }
            await incarca()
            #if DEBUG
            // Deschide panoul de filtre la pornire, pentru verificări automate.
            if ProcessInfo.processInfo.environment["SCORER_FILTRE"] == "1" {
                arataFiltre = true
            }
            #endif
        }
    }

    private var continut: some View {
        // Antetul stă în afara ScrollView-ului. Prins înăuntru, lista îi
        // trecea pe dedesubt până în dreptul ceasului, iar antetul arăta ca o
        // bucată lipită peste ecran.
        VStack(spacing: 0) {
            antet
            ScrollView {
                lista
                    .padding(.horizontal, 20)
                    .padding(.top, 18)
                    .padding(.bottom, 20)
            }
            .onScrollGeometryChange(for: Bool.self) { geometrie in
                geometrie.contentOffset.y + geometrie.contentInsets.top > 1
            } action: { _, acum in
                withAnimation(.easeOut(duration: 0.15)) { derulat = acum }
            }
        }
    }

    // MARK: - Antet: căutare + categorii

    /// Banda verde de sus: titlul, bara de căutare și sporturile, ca pe site.
    private var antet: some View {
        // Mai compact decât restul antetelor: aici lista de terenuri e ce contează.
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Terenuri").font(.caption.weight(.medium)).opacity(0.6)
                (Text("Caută terenuri.").font(.system(size: 25, weight: .semibold))
                 + Text(" Joacă azi.").font(.system(size: 23, weight: .regular, design: .serif).italic()).foregroundStyle(Tema.creta.opacity(0.6)))
                    .tracking(-0.6)
            }
            .padding(.horizontal, 20)

            baraDeCautare
                .padding(.horizontal, 20)

            categorii
        }
        .foregroundStyle(Tema.creta)
        // Titlul urcă în rândul barei de sus, pe linie cu poza de profil:
        // altfel rămânea un rând gol între bară și titlu.
        .padding(.top, -URCARE_ANTET)
        .padding(.bottom, 12)
        .background { FundalVerde() }
    }

    /// Un singur loc, evident, în care începe căutarea.
    private var baraDeCautare: some View {
        Button {
            arataFiltre = true
        } label: {
            HStack(spacing: 12) {
                Image(systemName: "magnifyingglass")
                    .font(.system(size: 16, weight: .semibold))
                    .foregroundStyle(Tema.accent)

                VStack(alignment: .leading, spacing: 1) {
                    Text(oras.isEmpty ? "Caută un teren" : oras)
                        .font(.subheadline.weight(.semibold))
                        .foregroundStyle(.primary)
                    Text(subtitluCautare)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }

                Spacer(minLength: 8)

                ZStack(alignment: .topTrailing) {
                    Image(systemName: "slider.horizontal.3")
                        .font(.system(size: 14, weight: .semibold))
                        .frame(width: 32, height: 32)
                        .background(Tema.fundal, in: .circle)
                    if filtreActive > 0 {
                        Circle()
                            .fill(Tema.accent)
                            .frame(width: 9, height: 9)
                            .offset(x: 1, y: -1)
                    }
                }
            }
            .padding(.vertical, 6)
            .padding(.leading, 16)
            .padding(.trailing, 7)
            // Bara e albă pe banda verde: culorile textului vin de la sistem, nu crem.
            .foregroundStyle(Color.primary)
            .background(Tema.fisa, in: .capsule)
            .shadow(color: .black.opacity(0.08), radius: 10, x: 0, y: 4)
        }
        .buttonStyle(.plain)
    }

    private var subtitluCautare: String {
        var bucati: [String] = []
        if let sportAles {
            let alese = sportAles.formate.map(\.cod).filter { dimensiuni.contains($0) }
            bucati.append(alese.isEmpty ? sportAles.eticheta : "\(sportAles.eticheta) \(alese.joined(separator: ", "))")
        }
        if let ziAleasa { bucati.append(ziAleasa.ziScurta) }
        if let oraDeLa {
            bucati.append(String(format: "%02d–%02d", oraDeLa, oraDeLa + durataOre))
        }
        if pretMax > 0 { bucati.append("sub \(Int(pretMax)) RON") }
        return bucati.isEmpty ? "Oriunde · oricând" : bucati.joined(separator: " · ")
    }

    private var categorii: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 24) {
                Categorie(simbol: "square.grid.2x2", eticheta: "Toate", activ: sportAles == nil) {
                    sportAles = nil
                    dimensiuni = []
                    Task { await incarca() }
                }
                ForEach(Sport.allCases, id: \.self) { sport in
                    Categorie(simbol: sport.simbol, eticheta: sport.eticheta, activ: sportAles == sport) {
                        sportAles = sportAles == sport ? nil : sport
                        dimensiuni = []
                        Task { await incarca() }
                    }
                }
            }
            .padding(.horizontal, 20)
        }
    }

    // MARK: - Lista

    @ViewBuilder
    private var lista: some View {
        if seIncarca {
            schelete
        } else if let eroare {
            stareEroare(eroare)
        } else if terenuri.isEmpty {
            stareFaraRezultate
        } else {
            rezultate
        }
    }

    private var schelete: some View {
        VStack(spacing: 26) {
            ForEach(0..<3, id: \.self) { _ in ScheletFisa(inaltime: 300) }
        }
    }

    private func stareEroare(_ mesaj: String) -> some View {
        StareGoala(
            simbol: "wifi.exclamationmark",
            titlu: "Nu am putut încărca",
            detaliu: mesaj,
            titluActiune: "Încearcă din nou",
            actiune: { Task { await incarca() } }
        )
    }

    private var stareFaraRezultate: some View {
        let areFiltre: Bool = filtreActive > 0 || sportAles != nil
        let detaliu: String = areFiltre
            ? "Încearcă alt sport sau scoate câteva filtre."
            : "Deocamdată nu există terenuri publicate."
        let titluActiune: String? = areFiltre ? "Șterge filtrele" : nil
        let actiune: (() -> Void)? = areFiltre ? { self.stergeFiltrele() } : nil

        return StareGoala(
            simbol: "magnifyingglass",
            titlu: "Niciun teren găsit",
            detaliu: detaliu,
            titluActiune: titluActiune,
            actiune: actiune
        )
    }

    private var rezultate: some View {
        VStack(spacing: 28) {
            HStack {
                Text("\(terenuri.count) \(terenuri.count == 1 ? "teren disponibil" : "terenuri disponibile")")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                Spacer()
            }
            ForEach(Array(terenuri.enumerated()), id: \.element.id) { index, teren in
                NavigationLink(value: teren.id) { CardTeren(teren: teren) }
                    .buttonStyle(.plain)
                    .intrareElement(index)
            }
        }
    }

    private func aplica(_ noua: CerereCautare) {
        sportAles = noua.sport
        dimensiuni = []
        if noua.deschideFiltre { arataFiltre = true }
        cerere.wrappedValue = nil
        Task { await incarca() }
    }

    private func stergeFiltrele() {
        oras = ""; sportAles = nil; dimensiuni = []; pretMax = 0; ziAleasa = nil; oraDeLa = nil; durataOre = 1
        Task { await incarca() }
    }

    private func incarca() async {
        if terenuri.isEmpty { seIncarca = true }
        eroare = nil

        var parametri: [String: String] = [:]
        if !oras.trimmingCharacters(in: .whitespaces).isEmpty { parametri["oras"] = oras }
        if let sportAles {
            parametri["sport"] = sportAles.rawValue
            let alese = sportAles.formate.map(\.cod).filter { dimensiuni.contains($0) }
            if !alese.isEmpty { parametri["dimensiune"] = alese.joined(separator: ",") }
        }
        if pretMax > 0 { parametri["pretMax"] = String(Int(pretMax)) }
        if let ziAleasa { parametri["zi"] = ZiApi.text(ziAleasa) }
        if ziAleasa != nil, let oraDeLa {
            parametri["oraDeLa"] = String(oraDeLa)
            parametri["oraPanaLa"] = String(oraDeLa + durataOre)
        }

        do {
            terenuri = try await ApiClient.shared.cere("terenuri", parametri: parametri, ca: [Teren].self)
        } catch {
            eroare = error.localizedDescription
        }
        seIncarca = false
    }
}

private struct Categorie: View {
    let simbol: String
    let eticheta: String
    let activ: Bool
    let actiune: () -> Void

    var body: some View {
        Button(action: actiune) {
            VStack(spacing: 5) {
                Image(systemName: simbol).font(.system(size: 17))
                Text(eticheta)
                    .font(.caption2.weight(activ ? .semibold : .regular))
                    .fixedSize()
                // Sublinierea verde-lime marchează categoria activă, pe banda verde.
                Capsule()
                    .fill(activ ? Tema.accentDeschis : .clear)
                    .frame(height: 2.5)
            }
            .foregroundStyle(activ ? Tema.creta : Tema.creta.opacity(0.55))
        }
        .buttonStyle(.plain)
    }
}

/// Poză mare, informații pe rânduri clare, mult aer între carduri.
struct CardTeren: View {
    let teren: Teren

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ZStack(alignment: .topTrailing) {
                PozaTeren(cale: teren.poze.first, sport: teren.sport, intreaga: true)
                    .frame(height: 240)
                    .frame(maxWidth: .infinity)
                    .clipped()
                    .clipShape(.rect(cornerRadius: Tema.razaFisa, style: .continuous))

                if teren.favorit {
                    Image(systemName: "heart.fill")
                        .font(.system(size: 13))
                        .foregroundStyle(.white)
                        .padding(8)
                        .background(.black.opacity(0.28), in: .circle)
                        .padding(12)
                }
            }
            .shadow(color: .black.opacity(0.10), radius: 14, x: 0, y: 6)

            VStack(alignment: .leading, spacing: 5) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(teren.nume).font(.headline).lineLimit(1)
                    Spacer(minLength: 0)
                    if let nota = teren.notaMedie {
                        HStack(spacing: 3) {
                            Image(systemName: "star.fill").font(.system(size: 11))
                            Text(String(format: "%.1f", nota)).font(.subheadline.weight(.medium))
                        }
                    }
                }

                Text("\(teren.sport.eticheta) · \(teren.oras)")
                    .font(.subheadline).foregroundStyle(.secondary)

                Text("Deschis \(String(format: "%02d", teren.oraDeschidere)):00 – \(String(format: "%02d", teren.oraInchidere)):00")
                    .font(.subheadline).foregroundStyle(.secondary)

                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Text("\(Int(teren.pretPeOra)) RON").font(.subheadline.weight(.semibold))
                    Text("/ oră").font(.subheadline).foregroundStyle(.secondary)
                    let formate = teren.sport.formateAlese(teren.formate)
                    if !formate.isEmpty {
                        Spacer(minLength: 8)
                        Label(formate.map(\.cod).joined(separator: " · "), systemImage: "person.2.fill")
                            .font(.caption.weight(.semibold).monospacedDigit())
                            .foregroundStyle(Tema.accent)
                    }
                }
                .padding(.top, 2)
            }
        }
    }
}
